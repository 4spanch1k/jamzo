import {
	Box3,
	type Camera,
	DynamicDrawUsage,
	Frustum,
	InstancedBufferAttribute,
	type InstancedMesh,
	Matrix4,
} from "three";

// Only static, unparented, world-space batches; never compact a shadow caster
// against the player camera (its offscreen geometry could still cast into view).
export function createStaticCuller() {
	const frustum = new Frustum(),
		pv = new Matrix4();
	const updates: ((frustum: Frustum) => void)[] = [];
	return {
		add(mesh: InstancedMesh) {
			if (!mesh.visible || mesh.castShadow || mesh.count < 12) return mesh;
			const geom = mesh.geometry;
			if (!geom.boundingBox) geom.computeBoundingBox();
			const bounds = geom.boundingBox;
			if (!bounds) return mesh;
			mesh.computeBoundingSphere(); // whole batch conservative at every later pose
			const spans: {
				first: number;
				last: number;
				box: Box3;
				visible: boolean;
			}[] = [];
			const local = new Box3(),
				m = new Matrix4();
			for (let first = 0; first < mesh.count; first += 12) {
				const last = Math.min(first + 12, mesh.count);
				const box = new Box3();
				for (let i = first; i < last; i++) {
					mesh.getMatrixAt(i, m);
					box.union(local.copy(bounds).applyMatrix4(m));
				}
				spans.push({ first, last, box, visible: true });
			}
			const attributes = [
				mesh.instanceMatrix,
				...(mesh.instanceColor ? [mesh.instanceColor] : []),
				...Object.values(geom.attributes).filter(
					(a): a is InstancedBufferAttribute =>
						a instanceof InstancedBufferAttribute,
				),
			];
			const streams = attributes.map((attr) => {
				attr.setUsage(DynamicDrawUsage);
				const source = attr.array.slice();
				return {
					attr,
					parts: spans.map(({ first, last }) =>
						source.subarray(first * attr.itemSize, last * attr.itemSize),
					),
				};
			});
			updates.push((f) => {
				let changed = false;
				for (const span of spans) {
					const visible = f.intersectsBox(span.box);
					if (span.visible !== visible) {
						span.visible = visible;
						changed = true;
					}
				}
				if (!changed) return;
				let n = 0;
				for (let i = 0; i < spans.length; i++) {
					const span = spans[i];
					if (!span.visible) continue;
					for (const { attr, parts } of streams)
						attr.array.set(parts[i], n * attr.itemSize);
					n += span.last - span.first;
				}
				mesh.count = n;
				if (n > 0)
					for (const { attr } of streams) {
						attr.clearUpdateRanges();
						attr.addUpdateRange(0, n * attr.itemSize);
						attr.needsUpdate = true;
					}
			});
			return mesh;
		},
		update(camera: Camera) {
			camera.updateMatrixWorld();
			frustum.setFromProjectionMatrix(
				pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
				camera.coordinateSystem,
			);
			for (const update of updates) update(frustum);
		},
	};
}
