// Looking Glass display constants
export const LKG_WIDTH = 420;
export const LKG_HEIGHT = 560;
export const VIEWER_DISTANCE = 0.5;
export const DISPLAY_HEIGHT = 6.1 * 0.0254;
export const DISPLAY_WIDTH = DISPLAY_HEIGHT * LKG_WIDTH / LKG_HEIGHT;

// resource URLs
export const ENVMAP_URL = 'https://raw.githubusercontent.com/gkjohnson/3d-demo-data/master/hdri/aristea_wreck_puresky_2k.hdr';
export const MATERIALS_URL = 'https://raw.githubusercontent.com/gkjohnson/ldraw-parts-library/master/colors/ldcfgalt.ldr';
export const PARTS_PATH = 'https://raw.githubusercontent.com/gkjohnson/ldraw-parts-library/master/complete/ldraw/';

// model catalog
export const MODELS = {
	'X-Wing': 'https://raw.githubusercontent.com/mrdoob/three.js/r150/examples/models/ldraw/officialLibrary/models/7140-1-X-wingFighter.mpd_Packed.mpd',
	'UCS AT-ST': 'https://raw.githubusercontent.com/mrdoob/three.js/r150/examples/models/ldraw/officialLibrary/models/10174-1-ImperialAT-ST-UCS.mpd_Packed.mpd',
	'Death Star': 'https://raw.githubusercontent.com/gkjohnson/ldraw-parts-library/master/models/10143-1 - Death Star II.mpd',
	'Lunar Vehicle': 'https://raw.githubusercontent.com/mrdoob/three.js/r150/examples/models/ldraw/officialLibrary/models/1621-1-LunarMPVVehicle.mpd_Packed.mpd',
};

[
	'6814-1 - Ice Tunnelator.mpd',
	'6861-2 - Super Model Building Instruction.mpd',
	'75060 - Slave I.mpd',
	'6983-1 - Ice Station Odyssey.mpd',
	'6835-1 - Saucer Scout.mpd',
	'21311 - Voltron - Voltron.mpd',
	'21303 - WALLE.mpd',
	'1180-1 - Space Port Moon Buggy.mpd',
	'10179-1 - Millennium Falcon - UCS.mpd',
	'6232-1 - Skeleton Crew.mpd',
	'6235 - Buried Treasure.mpd',
].forEach( name => {

	const cleanedName = name.replace( /.+?\s-\s/, '' ).replace( /\.mpd$/, '' );
	MODELS[ cleanedName ] = `https://raw.githubusercontent.com/gkjohnson/ldraw-parts-library/master/models/${ name }`;

} );

// rendering defaults
export const RENDER_DEFAULTS = {
	enable: true,
	renderScale: 1,
	tiles: 1,
	samplesPerFrame: 1,
	bounces: 5,
	filterGlossyFactor: 0.5,
	pause: false,
	tiltingPreview: true,
	animationSpeed: 1,
	numViews: 54,
	viewCone: 35,
};

// returns a set of derivative LKG view parameters based on display constants and
// the passed number of views
export function getLkgParams( numViews ) {

	// https://github.com/Looking-Glass/looking-glass-webxr/blob/93508561550e131403b63dd9eff91eb8de0942ca/src/LookingGlassConfig.js#L113
	const numPixels = LKG_WIDTH * LKG_HEIGHT * numViews;
	const bufferWidth = 2 ** Math.ceil( Math.log2( Math.max( Math.sqrt( numPixels ), LKG_WIDTH ) ) );

	const quiltTilesX = Math.floor( bufferWidth / LKG_WIDTH );
	const quiltTilesY = Math.ceil( numViews / quiltTilesX );
	const quiltWidth = LKG_WIDTH * quiltTilesX;
	const quiltHeight = LKG_HEIGHT * quiltTilesY;

	return {
		numViews,
		numPixels,
		bufferWidth,
		quiltTilesX,
		quiltTilesY,
		quiltWidth,
		quiltHeight,
	};

}
