import * as T from "three";

// The authored office/residential spandrel primitive consists of thin, closed
// window boxes. The distant tier retains the original exterior face, with its
// original normal, color and UVs; only subpixel returns disappear.
export function prepareWindowLod(geometry: T.BufferGeometry) {
	const indices = geometry.index,
		positions = geometry.getAttribute("position");
	if (!indices || !positions || indices.count % 36 !== 0) return;
	const faces: number[] = [],
		returns: number[] = [],
		buried: number[] = [];
	const box = new T.Box3(),
		point = new T.Vector3();
	let thickness = 0;
	for (let first = 0; first < indices.count; first += 36) {
		box.makeEmpty();
		for (let i = first; i < first + 36; i++)
			box.expandByPoint(point.fromBufferAttribute(positions, indices.getX(i)));
		const axis = box.max.x - box.min.x < box.max.z - box.min.z ? "x" : "z";
		const depth = box.max[axis] - box.min[axis];
		if (depth <= 0 || depth > 0.2) return;
		thickness = Math.max(thickness, depth);
		const outer =
			box.max[axis] + box.min[axis] > 0 ? box.max[axis] : box.min[axis];
		const inner = outer === box.max[axis] ? box.min[axis] : box.max[axis];
		const count = faces.length,
			buriedCount = buried.length;
		for (let i = first; i < first + 36; i += 3) {
			const tri = [indices.getX(i), indices.getX(i + 1), indices.getX(i + 2)];
			const exterior = tri.every(
				(k) => (axis === "x" ? positions.getX(k) : positions.getZ(k)) === outer,
			);
			const interior = tri.every(
				(k) => (axis === "x" ? positions.getX(k) : positions.getZ(k)) === inner,
			);
			(exterior ? faces : interior ? buried : returns).push(...tri);
		}
		if (faces.length - count !== 6 || buried.length - buriedCount !== 6) return;
	}
	geometry.setIndex(faces.concat(returns, buried));
	return {
		faceIndices: faces.length,
		shellIndices: faces.length + returns.length,
		allIndices: indices.count,
		thickness,
	};
}

export function cityBatches() {
	const view = new T.Frustum(),
		pv = new T.Matrix4(),
		eyeCenter = new T.Vector3();
	const groups: ((
		camera: T.PerspectiveCamera,
		pixels: number,
		shadows: boolean,
	) => void)[] = [];
	return {
		add(batch: T.InstancedMesh, lod?: ReturnType<typeof prepareWindowLod>) {
			// Current block sizes are 1–12. Larger future batches keep Three's
			// native group frustum culling rather than overflowing a visibility mask.
			if ((!lod && batch.count < 2) || batch.count > 30) return;
			const geo = batch.geometry;
			geo.computeBoundingBox();
			const local = geo.boundingBox;
			if (!local) return;
			const sites = Array.from({ length: batch.count }, (_, i) => {
				const matrix = new T.Matrix4();
				batch.getMatrixAt(i, matrix);
				const bounds = local.clone().applyMatrix4(matrix);
				return {
					matrix,
					bounds,
					sphere: bounds.getBoundingSphere(new T.Sphere()),
					scale: matrix.getMaxScaleOnAxis(),
				};
			});
			const all = (1 << sites.length) - 1;
			let lastMask = all,
				far = false;
			batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
			groups.push((camera, pixels, shadows) => {
				let mask = 0,
					maxWidth = 0;
				for (let i = 0; i < sites.length; i++) {
					const site = sites[i];
					if (!shadows && !view.intersectsBox(site.bounds)) continue;
					mask |= 1 << i;
					if (lod && !shadows) {
						const z =
							-eyeCenter
								.copy(site.sphere.center)
								.applyMatrix4(camera.matrixWorldInverse).z - site.sphere.radius;
						maxWidth = Math.max(
							maxWidth,
							(pixels * lod.thickness * site.scale) / Math.max(camera.near, z),
						);
					}
				}
				if (lod) {
					far = !shadows && maxWidth < (far ? 0.9 : 0.7);
					// Rear caps of these extruded panes are buried in the masonry. Keep
					// the full mesh for closeups and the independent sunlight camera.
					geo.setDrawRange(
						0,
						shadows || maxWidth >= 10
							? lod.allIndices
							: far
								? lod.faceIndices
								: lod.shellIndices,
					);
				}
				if (mask === lastMask) return;
				lastMask = mask;
				batch.visible = mask !== 0;
				batch.count = 0;
				for (let i = 0; i < sites.length; i++)
					if (mask & (1 << i))
						batch.setMatrixAt(batch.count++, sites[i].matrix);
				batch.instanceMatrix.needsUpdate = true;
			});
		},
		frame(camera: T.PerspectiveCamera, bufferHeight: number, shadows: boolean) {
			camera.updateMatrixWorld();
			view.setFromProjectionMatrix(
				pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
			);
			// Include off-axis perspective magnification at the image corner.
			const scale = camera.projectionMatrix.elements[5];
			const pixels = bufferHeight * 0.5 * Math.hypot(scale, camera.aspect, 1);
			for (const update of groups) update(camera, pixels, shadows);
		},
	};
}
