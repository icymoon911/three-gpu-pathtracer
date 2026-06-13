import {
	DoubleSide,
	Mesh,
	MeshStandardMaterial,
	PlaneGeometry,
} from 'three';
import { generateRadialFloorTexture } from './generateRadialFloorTexture.js';

/**
 * Create a circular floor plane with radial gradient texture.
 * @param {object} options
 * @param {number} options.textureSize - Resolution of the floor texture (default 2048)
 * @param {number} options.scale - Scale of the floor plane (default 5)
 * @param {number} options.color - Floor color (default 0x111111)
 * @param {number} options.roughness - Floor roughness (default 0.2)
 * @param {number} options.metalness - Floor metalness (default 0.2)
 * @returns {Mesh}
 */
export function createFloor( options = {} ) {

	const {
		textureSize = 2048,
		scale = 5,
		color = 0x111111,
		roughness = 0.2,
		metalness = 0.2,
	} = options;

	const floorTex = generateRadialFloorTexture( textureSize );
	const floorPlane = new Mesh(
		new PlaneGeometry(),
		new MeshStandardMaterial( {
			map: floorTex,
			transparent: true,
			color,
			roughness,
			metalness,
			side: DoubleSide,
		} ),
	);
	floorPlane.scale.setScalar( scale );
	floorPlane.rotation.x = - Math.PI / 2;

	return floorPlane;

}
