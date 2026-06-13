import {
	Box3,
	LoadingManager,
	Sphere,
	MeshPhysicalMaterial,
} from 'three';
import { LDrawLoader } from 'three/examples/jsm/loaders/LDrawLoader.js';
import { LDrawUtils } from 'three/examples/jsm/utils/LDrawUtils.js';
import { MATERIALS_URL, PARTS_PATH } from './lkgConfig.js';

/**
 * Processing pipeline steps for LDraw models.
 * Each step mutates the model group in place and can be extended.
 */

// Remove line segments that don't render well in path tracing
function removeLineSegments( model ) {

	const toRemove = [];
	model.traverse( c => {

		if ( c.isLineSegments ) {

			toRemove.push( c );

		}

	} );
	toRemove.forEach( c => c.parent.remove( c ) );

}

// Reduce roughness on all mesh materials for shinier Lego appearance
function adjustMaterialRoughness( model, factor = 0.25 ) {

	model.traverse( c => {

		if ( c.isMesh && c.material ) {

			c.material.roughness *= factor;

		}

	} );

}

// Convert semi-transparent materials to physical transmission materials
function convertOpacityToTransmission( model, ior = 1.4 ) {

	model.traverse( c => {

		if ( ! c.material ) return;

		const material = c.material;
		if ( material.opacity >= 0.65 || material.opacity <= 0.2 ) return;

		const newMaterial = new MeshPhysicalMaterial();
		for ( const key in material ) {

			if ( material[ key ] === null ) continue;

			if ( material[ key ].isTexture ) {

				newMaterial[ key ] = material[ key ];

			} else if ( material[ key ].copy && material[ key ].constructor === newMaterial[ key ].constructor ) {

				newMaterial[ key ].copy( material[ key ] );

			} else if ( ( typeof material[ key ] ) === 'number' ) {

				newMaterial[ key ] = material[ key ];

			}

		}

		newMaterial.opacity = 1.0;
		newMaterial.transmission = 1.0;
		newMaterial.thickness = 1.0;
		newMaterial.ior = ior;

		const hsl = {};
		newMaterial.color.getHSL( hsl );
		hsl.l = Math.max( hsl.l, 0.35 );
		newMaterial.color.setHSL( hsl.h, hsl.s, hsl.l );

		c.material = newMaterial;

	} );

}

// Center the model at origin and scale to fit LKG view volume
function centerAndScaleModel( model ) {

	const box = new Box3();
	box.setFromObject( model );
	model.position
		.addScaledVector( box.min, - 0.5 )
		.addScaledVector( box.max, - 0.5 );

	const sphere = new Sphere();
	box.getBoundingSphere( sphere );

	const boxRadius2d = Math.sqrt( box.min.x ** 2 + box.min.z ** 2 );
	const widthRadiusScale = 0.06 / Math.min( boxRadius2d, sphere.radius );
	const heightRadiusScale = 0.14 / ( box.max.y - box.min.y );
	const scaleRadius = Math.min( widthRadiusScale, heightRadiusScale );

	// scale the model to 0.06 m so it fits within the LKG view volume
	model.scale.setScalar( scaleRadius );
	model.position.multiplyScalar( scaleRadius );
	model.updateMatrixWorld();

}

// The default processing pipeline applied to every LDraw model after loading
const DEFAULT_PROCESSORS = [
	removeLineSegments,
	adjustMaterialRoughness,
	( model ) => convertOpacityToTransmission( model, 1.4 ),
	centerAndScaleModel,
];

/**
 * Load an LDraw model, merge it, and run the processing pipeline.
 * @param {string} modelUrl - URL of the model file
 * @param {object} options
 * @param {function} options.onProgress - Progress callback (url, loaded, total)
 * @param {Array<function>} options.processors - Custom processing pipeline (replaces default)
 * @returns {Promise<Group>} The processed model group (rotation already set)
 */
export async function loadLDrawModel( modelUrl, options = {} ) {

	const { onProgress, processors = DEFAULT_PROCESSORS } = options;

	const manager = new LoadingManager();
	if ( onProgress ) {

		manager.onProgress = onProgress;

	}

	const loader = new LDrawLoader( manager );
	await loader.preloadMaterials( MATERIALS_URL );
	loader.setPartsLibraryPath( PARTS_PATH );

	const result = await loader.loadAsync( modelUrl );
	const model = LDrawUtils.mergeObject( result );
	model.rotation.set( Math.PI, 0, 0 );

	// Run each processor in sequence
	for ( const processor of processors ) {

		processor( model );

	}

	return model;

}

export {
	removeLineSegments,
	adjustMaterialRoughness,
	convertOpacityToTransmission,
	centerAndScaleModel,
	DEFAULT_PROCESSORS,
};
