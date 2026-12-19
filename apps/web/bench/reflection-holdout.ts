// Imported only by an explicitly configured benchmark build. Never changes the
// shipped game, camera, draw list, material transparency, direct lights or shadows.
import * as T from "three";

export function isolateReflectionCategory(
	scene: T.Scene,
	cars: T.Object3D[],
	category: string,
) {
	const carParts = new Set<T.Object3D>();
	for (const car of cars) car.traverse((o) => carParts.add(o));
	const selected = new Set<T.Material>();
	scene.traverse((object) => {
		if (!(object instanceof T.Mesh)) return;
		const materials = Array.isArray(object.material)
			? object.material
			: [object.material];
		for (const m of materials) {
			if (
				!(
					m instanceof T.MeshStandardMaterial ||
					m instanceof T.MeshLambertMaterial ||
					m instanceof T.MeshPhongMaterial
				) ||
				m.envMap
			)
				continue;
			const group = carParts.has(object)
				? "cars"
				: /^(ArqaAtrium|ArbatArcade):/.test(object.name)
					? "near"
					: /^(BronzeTerraces|BalconyHouse):/.test(object.name)
						? "mid"
						: object.name.startsWith("EsentaiCourt:") ||
								m.customProgramCacheKey().startsWith("rush-facade-probe")
							? "far"
							: null;
			if (group === category) selected.add(m);
		}
	});
	if (!selected.size)
		throw Error("No environment-lit material in holdout: " + category);
	for (const m of selected) {
		const upstream = m.onBeforeCompile.bind(m);
		const key = m.customProgramCacheKey();
		m.customProgramCacheKey = () => key + ":holdout-no-scene-ibl";
		m.onBeforeCompile = (params, gl) => {
			Object.assign(params, {
				envMap: false,
				envMapPMREM: false,
				envMapMaxLod: null,
			});
			upstream(params, gl);
		};
		m.needsUpdate = true;
	}
	return selected.size;
}
