import { MeshStandardMaterial, ShaderChunk, type Material } from "three";

// Only for flat, front-sided, static architecture without normal maps. Diffuse
// irradiance is identical across each face; keep shadows and direct light per pixel.
export function facadeProbe<T extends Material>(
	material: T,
	distantGlass = false,
): T {
	const vertexSpecular =
		distantGlass && material instanceof MeshStandardMaterial;
	material.onBeforeCompile = (shader) => {
		// r187 supplies these on the actual program even though @types still lists cubeUV.
		if (!("envMapMaxLod" in shader) || typeof shader.envMapMaxLod !== "number")
			return;
		const lod = shader.envMapMaxLod.toFixed(1);
		const varying =
			"varying vec3 vFacadeSky;\n" +
			(vertexSpecular ? "varying vec3 vFacadeReflection;\n" : "");
		const uniforms =
			"uniform samplerCube envMap; uniform mat3 envMapRotation; uniform float envMapIntensity;\n";
		shader.vertexShader =
			varying +
			uniforms +
			(vertexSpecular ? "uniform float roughness;\n" : "") +
			shader.vertexShader.replace(
				"#include <project_vertex>",
				`
				#include <project_vertex>
				vec3 facadeN = normalize(transformedNormal);
				vec3 skyDirection = transformNormalByInverseViewMatrix(facadeN, viewMatrix);
				vFacadeSky = PI * envMapIntensity * textureLod(envMap, envMapRotation * skyDirection, ${lod}).rgb;
				${
					vertexSpecular
						? `
				vec3 viewRay = reflect(normalize(mvPosition.xyz), facadeN);
				vec3 glossyRay = normalize(mix(viewRay, facadeN, pow4(roughness)));
				vec3 facadeR = transformDirectionByInverseViewMatrix(glossyRay, viewMatrix);
				vFacadeReflection = envMapIntensity * textureLod(envMap, envMapRotation * facadeR, ${lod} * roughness * (2.0 - roughness)).rgb;`
						: ""
				}
			`,
			);
		let indirect = ShaderChunk.lights_fragment_maps.replace(
			"getIBLIrradiance( geometryNormal )",
			"vFacadeSky",
		);
		if (vertexSpecular)
			indirect = indirect.replace(
				"getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )",
				"vFacadeReflection",
			);
		shader.fragmentShader =
			varying +
			shader.fragmentShader.replace(
				"#include <lights_fragment_maps>",
				indirect,
			);
	};
	material.customProgramCacheKey = () =>
		vertexSpecular
			? "rush-facade-probe-sky-and-gloss-v1"
			: "rush-facade-probe-sky-v1";
	return material;
}
