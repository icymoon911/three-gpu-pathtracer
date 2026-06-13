import {
	ACESFilmicToneMapping,
	CustomBlending,
	MathUtils,
	MeshBasicMaterial,
	Scene,
	Vector4,
	WebGLRenderer,
} from 'three';
import { GUI } from 'three/examples/jsm/libs/lil-gui.module.min.js';
import Stats from 'three/examples/jsm/libs/stats.module.js';
import { PhysicalCamera } from 'three-gpu-pathtracer';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { QuiltPreviewMaterial } from './materials/QuiltPreviewMaterial.js';
import { QuiltPathTracingRenderer } from '../src/core/QuiltPathTracingRenderer.js';
import { LookingGlassWebXRPolyfill, LookingGlassConfig } from '@lookingglass/webxr';
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js';

import {
	LKG_HEIGHT,
	VIEWER_DISTANCE,
	DISPLAY_WIDTH,
	DISPLAY_HEIGHT,
	ENVMAP_URL,
	MODELS,
	RENDER_DEFAULTS,
	getLkgParams,
} from './utils/lkgConfig.js';
import { loadEnvironment } from './utils/loadEnvironment.js';
import { loadLDrawModel } from './utils/loadLDrawModel.js';
import { assembleScene } from './utils/assembleScene.js';

// Resolve initial model from URL hash
const hashModel = decodeURI( window.location.hash.replace( /^#/, '' ) );

const params = {
	...RENDER_DEFAULTS,
	model: hashModel in MODELS ? hashModel : 'Voltron - Voltron',
	viewerDistance: VIEWER_DISTANCE,
	saveQuilt: () => saveQuilt(),
};

// DOM references
let loadingEl, samplesEl, distEl;

// Rendering objects
let renderer, camera, scene;
let ptRenderer, fsQuad, previewQuad, controls;
let gui, stats, saveButton;
const _viewport = new Vector4();

// Derived LKG state
let lkgParams = getLkgParams( params.numViews );

init();

async function init() {

	// Grab DOM elements
	distEl = document.getElementById( 'distance' );
	loadingEl = document.getElementById( 'loading' );
	samplesEl = document.getElementById( 'samples' );

	// Core renderer
	renderer = new WebGLRenderer( { antialias: true } );
	renderer.toneMapping = ACESFilmicToneMapping;
	renderer.physicallyCorrectLights = true;
	renderer.xr.enabled = true;
	document.body.appendChild( renderer.domElement );

	scene = new Scene();

	// Camera
	const aspect = window.innerWidth / window.innerHeight;
	camera = new PhysicalCamera( 60, aspect, 0.025, 500 );
	camera.position.set( 0.43, 0.06, - 0.2 ).normalize().multiplyScalar( 0.48 );
	camera.bokehSize = 0;

	// Path tracing renderer
	ptRenderer = new QuiltPathTracingRenderer( renderer );
	ptRenderer.tiles.set( params.tiles, params.tiles );
	ptRenderer.camera = camera;

	camera.fov = ptRenderer.viewFoV * MathUtils.RAD2DEG;
	camera.updateProjectionMatrix();

	// Fullscreen quads
	fsQuad = new FullScreenQuad( new MeshBasicMaterial( {
		map: ptRenderer.target.texture,
		blending: CustomBlending,
	} ) );

	previewQuad = new FullScreenQuad( new QuiltPreviewMaterial( {
		quiltMap: ptRenderer.target.texture,
		quiltDimensions: ptRenderer.quiltDimensions,
		aspectRatio: ptRenderer.displayAspect,
	} ) );

	// Orbit controls
	controls = new OrbitControls( camera, renderer.domElement );
	controls.addEventListener( 'change', () => ptRenderer.reset() );

	// Looking Glass XR config
	LookingGlassConfig.tileHeight = LKG_HEIGHT;
	LookingGlassConfig.numViews = params.numViews;
	LookingGlassConfig.inlineView = 2;

	// Stats
	stats = new Stats();
	document.body.appendChild( stats.dom );

	// GUI
	buildGui();

	// Initial size
	onResize();
	onLkgParamsChange();
	window.addEventListener( 'resize', onResize );

	// Start async resource loading
	await loadResources();

}

async function loadResources() {

	let failed = false;

	// Load environment map (non-blocking, resolves when ready)
	loadEnvironment( ENVMAP_URL, scene, ptRenderer ).catch( () => {} );

	// Load LDraw model with progress reporting
	let model;
	try {

		model = await loadLDrawModel( MODELS[ params.model ], {
			onProgress: ( url, loaded, total ) => {

				if ( failed ) return;
				const percent = Math.floor( 100 * loaded / total );
				loadingEl.innerText = `Loading : ${ percent }%`;

			},
		} );

	} catch ( err ) {

		failed = true;
		loadingEl.innerText = 'Failed to load model. ' + err.message;
		return;

	}

	// Assemble scene with model + floor, generate BVH
	try {

		await assembleScene( model, ptRenderer, renderer, scene, {
			onBVHProgress: v => {

				const percent = Math.floor( 100 * v );
				loadingEl.innerText = `Building BVH : ${ percent }%`;

			},
		} );

	} catch ( err ) {

		failed = true;
		loadingEl.innerText = 'Failed to build scene. ' + err.message;
		return;

	}

	// Ready to render
	loadingEl.style.visibility = 'hidden';
	renderer.domElement.style.visibility = 'visible';
	ptRenderer.reset();

	// Initialize LKG XR
	new LookingGlassWebXRPolyfill();
	document.body.append( VRButton.createButton( renderer ) );

	// Start render loop
	renderer.setAnimationLoop( animate );

}

function animate() {

	// Skip rendering if env map hasn't loaded yet
	if ( ! scene.environment ) return;

	// Disable XR so three.js doesn't hijack the camera (re-enable at end).
	// We need it enabled otherwise so we can start an XR session.
	renderer.xr.enabled = false;
	stats.update();

	if ( ptRenderer.samples < 1.0 || ! params.enable ) {

		renderer.render( scene, camera );

	}

	if ( params.enable ) {

		// Update path tracer uniforms
		ptRenderer.material.filterGlossyFactor = params.filterGlossyFactor;
		ptRenderer.material.bounces = params.bounces;
		ptRenderer.material.physicalCamera.updateFrom( camera );
		camera.updateMatrixWorld();

		if ( ! params.pause || ptRenderer.samples < 1 ) {

			for ( let i = 0, l = params.samplesPerFrame; i < l; i ++ ) {

				ptRenderer.update();

			}

		}

		renderer.autoClear = false;

		if ( ptRenderer.samples > 1 && params.tiltingPreview && ! renderer.xr.isPresenting ) {

			// Animated tilting preview
			const displayIndex = ( 0.5 + 0.5 * Math.sin( params.animationSpeed * window.performance.now() * 0.0025 ) ) * ptRenderer.viewCount;
			previewQuad.material.displayIndex = Math.floor( displayIndex );
			previewQuad.material.aspectRatio = ptRenderer.displayAspect * window.innerHeight / window.innerWidth;
			previewQuad.material.heightScale = Math.min( LKG_HEIGHT / window.innerHeight, 1.0 );
			previewQuad.render( renderer );

		} else if ( renderer.xr.isPresenting ) {

			// XR presenting: show first view until full quilt is ready
			LookingGlassConfig.numViews = ptRenderer.samples < 1.0 ? 1 : params.numViews;

			renderer.getViewport( _viewport );
			renderer.setViewport( 0, 0, lkgParams.quiltWidth, lkgParams.quiltHeight );
			fsQuad.render( renderer );
			renderer.setViewport( _viewport );

		} else {

			// Full quilt
			fsQuad.render( renderer );

		}

		renderer.autoClear = true;

	}

	// Toggle save button based on XR state
	saveButton.disable( renderer.xr.isPresenting );

	// Re-enable XR for session start
	renderer.xr.enabled = true;
	samplesEl.innerText = `Samples: ${ Math.floor( ptRenderer.samples ) }`;
	distEl.innerText = `Distance: ${ camera.position.length().toFixed( 2 ) }`;

}

// Update derived LKG state when view parameters change
function onLkgParamsChange() {

	const { renderScale, viewCone, viewerDistance } = params;

	lkgParams = getLkgParams( params.numViews );

	LookingGlassConfig.numViews = lkgParams.numViews;
	ptRenderer.viewCount = lkgParams.numViews;
	ptRenderer.viewCone = viewCone * MathUtils.DEG2RAD;
	ptRenderer.setFromDisplayView( viewerDistance, DISPLAY_WIDTH, DISPLAY_HEIGHT );
	ptRenderer.setSize( renderScale * lkgParams.quiltWidth, renderScale * lkgParams.quiltHeight );
	ptRenderer.quiltDimensions.set( lkgParams.quiltTilesX, lkgParams.quiltTilesY );

}

function onResize() {

	const w = window.innerWidth;
	const h = window.innerHeight;
	renderer.setSize( w, h );
	renderer.setPixelRatio( window.devicePixelRatio );

	const aspect = w / h;
	camera.aspect = aspect;
	camera.updateProjectionMatrix();

}

function saveQuilt() {

	renderer.setSize( ptRenderer.target.width, ptRenderer.target.height );
	fsQuad.render( renderer );

	const imageURL = renderer.domElement.toDataURL( 'image/png' );
	const anchor = document.createElement( 'a' );
	anchor.href = imageURL;
	anchor.download = 'preview.png';
	anchor.click();
	anchor.remove();

	onResize();

}

function buildGui() {

	gui = new GUI();

	gui.add( params, 'model', Object.keys( MODELS ) ).onChange( v => {

		window.location.hash = v;
		window.location.reload();

	} );
	gui.add( params, 'enable' );
	gui.add( params, 'renderScale', 0.1, 1.0, 0.01 ).onChange( () => {

		onLkgParamsChange();
		ptRenderer.reset();

	} );
	saveButton = gui.add( params, 'saveQuilt' );

	const ptFolder = gui.addFolder( 'Path Tracing' );
	ptFolder.add( params, 'pause' );
	ptFolder.add( params, 'bounces', 1, 20, 1 ).onChange( () => ptRenderer.reset() );
	ptFolder.add( params, 'filterGlossyFactor', 0, 1 ).onChange( () => ptRenderer.reset() );
	ptFolder.add( params, 'samplesPerFrame', 1, 10, 1 );
	ptFolder.add( params, 'tiles', 1, 3, 1 ).onChange( v => ptRenderer.tiles.setScalar( v ) );

	const lkgFolder = gui.addFolder( 'Looking Glass Views' );
	lkgFolder.add( params, 'numViews', 1, 100, 1 ).onChange( () => {

		onLkgParamsChange();
		ptRenderer.reset();

	} );
	lkgFolder.add( params, 'viewCone', 10, 70, 0.1 ).onChange( () => {

		onLkgParamsChange();
		ptRenderer.reset();

	} );
	lkgFolder.add( params, 'viewerDistance', 0.2, 2, 0.1 ).onChange( () => {

		onLkgParamsChange();
		ptRenderer.reset();

	} );

	const quiltPreviewFolder = gui.addFolder( 'Preview' );
	quiltPreviewFolder.add( params, 'tiltingPreview' );
	quiltPreviewFolder.add( params, 'animationSpeed', 0, 2 );
	quiltPreviewFolder.open();

}
