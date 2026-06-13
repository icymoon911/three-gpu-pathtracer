import { Box3, Group } from 'three';
import { PathTracingSceneGenerator } from '../../src/core/PathTracingSceneGenerator.js';
import { createFloor } from './createFloor.js';

/**
 * Assemble a model and floor into a scene group, generate BVH, and update
 * the path tracing renderer's material data.
 *
 * This is the central "model switch" routine: it takes a processed model,
 * assembles the scene, and pushes all geometry/material data to the GPU.
 *
 * @param {Group} model - Processed LDraw model (already rotated/scaled)
 * @param {QuiltPathTracingRenderer} ptRenderer - Path tracing renderer
 * @param {WebGLRenderer} renderer - WebGL renderer for texture uploads
 * @param {Scene} scene - Three.js scene to add the result to
 * @param {object} options
 * @param {function} options.onBVHProgress - Progress callback for BVH build (0..1)
 * @param {Mesh|null} options.floor - Custom floor mesh (default: creates standard floor)
 * @returns {Promise<{scene: Group, generator: PathTracingSceneGenerator}>}
 */
export async function assembleScene( model, ptRenderer, renderer, scene, options = {} ) {

	const { onBVHProgress, floor = null } = options;

	// Position the floor at the bottom of the model's bounding box
	const box = new Box3();
	box.setFromObject( model );

	const floorMesh = floor || createFloor();
	floorMesh.position.y = box.min.y;

	const group = new Group();
	group.add( model, floorMesh );
	group.updateMatrixWorld( true );

	// Generate BVH
	const generator = new PathTracingSceneGenerator();
	const result = await generator.generate( group, {
		onProgress: v => {

			if ( onBVHProgress ) onBVHProgress( v );

		},
	} );

	// Add to scene
	scene.add( result.scene );

	// Push geometry and material data to path tracer
	const { bvh, textures, materials, geometry } = result;
	const material = ptRenderer.material;

	material.bvh.updateFrom( bvh );
	material.attributesArray.updateFrom(
		geometry.attributes.normal,
		geometry.attributes.tangent,
		geometry.attributes.uv,
		geometry.attributes.color,
	);
	material.materialIndexAttribute.updateFrom( geometry.attributes.materialIndex );
	material.textures.setTextures( renderer, textures, 2048, 2048 );
	material.materials.updateFrom( materials, textures );

	generator.dispose();

	return result;

}

/**
 * Remove all model groups from the scene (those added by assembleScene).
 * Keeps lights, environment, etc. intact.
 * @param {Scene} scene
 */
export function clearSceneModels( scene ) {

	const toRemove = [];
	scene.children.forEach( child => {

		if ( child.isGroup ) {

			toRemove.push( child );

		}

	} );
	toRemove.forEach( child => {

		scene.remove( child );
		child.traverse( c => {

			if ( c.geometry ) c.geometry.dispose();
			if ( c.material ) {

				if ( Array.isArray( c.material ) ) {

					c.material.forEach( m => m.dispose() );

				} else {

					c.material.dispose();

				}

			}

		} );

	} );

}
