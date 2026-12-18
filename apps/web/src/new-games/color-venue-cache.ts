import * as T from "three";

/**
 * The arena's architecture and its camera are fixed between resizes. Cache
 * the actual lit, MSAA-resolved display colour and a matching depth texture;
 * skaters, paint, pickups and particles still render in 3D every animation
 * frame and depth-test against the real venue. Nothing comes from a poster.
 */
export function cacheColorVenue(
	renderer: T.WebGLRenderer,
	scene: T.Scene,
	camera: T.Camera,
) {
	const venue = new T.Scene();
	for (const child of [...scene.children]) {
		if (child instanceof T.Light) venue.add(child.clone());
		else venue.add(child);
	}
	const depthOnly = new T.MeshBasicMaterial({ colorWrite: false });
	const depthTarget = new T.WebGLRenderTarget(1, 1, {
		depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
	});
	const copy = new T.RawShaderMaterial({
		glslVersion: T.GLSL3,
		uniforms: {
			displayColour: { value: null as T.FramebufferTexture | null },
			venueDepth: { value: depthTarget.depthTexture },
		},
		vertexShader: `in vec3 position;
      void main(){ gl_Position=vec4(position,1.); }`,
		fragmentShader: `precision highp float;
      uniform highp sampler2D displayColour, venueDepth;
      out vec4 frag;
      void main() {
        ivec2 at=ivec2(gl_FragCoord.xy);
        frag=texelFetch(displayColour,at,0);
        gl_FragDepth=texelFetch(venueDepth,at,0).r;
      }`,
		blending: T.NoBlending,
		depthFunc: T.AlwaysDepth,
	});
	const geometry = new T.BufferGeometry();
	geometry.setAttribute(
		"position",
		new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
	);
	const plate = new T.Mesh(geometry, copy);
	plate.frustumCulled = false;
	plate.renderOrder = -1_000_000;
	scene.add(plate);
	const size = new T.Vector2();
	let dirty = true;
	return {
		venue,
		invalidate() {
			dirty = true;
		},
		prepare() {
			if (!dirty) return;
			renderer.getDrawingBufferSize(size);
			let colour = copy.uniforms.displayColour.value;
			if (
				!colour ||
				colour.image.width !== size.x ||
				colour.image.height !== size.y
			) {
				colour?.dispose();
				colour = new T.FramebufferTexture(size.x, size.y);
				copy.uniforms.displayColour.value = colour;
				depthTarget.setSize(size.x, size.y);
			}
			// Capture the default framebuffer, not a second tone-mapping pipeline.
			renderer.render(venue, camera);
			renderer.copyFramebufferToTexture(colour);
			renderer.setRenderTarget(depthTarget);
			venue.overrideMaterial = depthOnly;
			renderer.render(venue, camera);
			venue.overrideMaterial = null;
			renderer.setRenderTarget(null);
			dirty = false;
		},
		dispose() {
			plate.removeFromParent();
			geometry.dispose();
			copy.uniforms.displayColour.value?.dispose();
			copy.dispose();
			depthOnly.dispose();
			depthTarget.dispose();
			// Return authoring objects so the owning scene's normal disposal path
			// still discovers and frees every original venue geometry and material.
			for (const child of [...venue.children])
				if (!(child instanceof T.Light)) scene.add(child);
		},
	};
}
