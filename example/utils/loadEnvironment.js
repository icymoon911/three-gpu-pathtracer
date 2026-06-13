import { EquirectangularReflectionMapping } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

/**
 * Load an HDR environment map and apply it to the scene.
 * @param {string} url - HDR file URL
 * @param {Scene} scene - Three.js scene to apply environment to
 * @param {QuiltPathTracingRenderer} ptRenderer - Path tracing renderer to update
 * @returns {Promise<THREE.Texture>}
 */
export function loadEnvironment( url, scene, ptRenderer ) {

	return new Promise( ( resolve, reject ) => {

		new HDRLoader().load(
			url,
			texture => {

				texture.mapping = EquirectangularReflectionMapping;
				scene.environment = texture;
				scene.background = texture;
				ptRenderer.material.envMapInfo.updateFrom( texture );
				ptRenderer.reset();
				resolve( texture );

			},
			undefined,
			reject,
		);

	} );

}
