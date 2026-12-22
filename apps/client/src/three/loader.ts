import { LoadingManager } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { reportDownload } from './downloads';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

declare const __MODELS_VERSION__: string;

const MODELS = `${import.meta.env.BASE_URL}models/`;
/** Address of a file in `public/models`, versioned so browsers can cache it for good. */
export const modelUrl = (path: string): string => `${MODELS}${path}?v=${__MODELS_VERSION__}`;

// Textures are named inside the models, so the version is added to them here.
const manager = new LoadingManager();
manager.setURLModifier((url) => (url.startsWith(MODELS) && !url.includes('?') ? `${url}?v=${__MODELS_VERSION__}` : url));
const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);

/** Loads a model from `public/models`; they are all packed by tools/pack-glb.mjs. */
export const loadGLB = (path: string): Promise<GLTF> => loader.loadAsync(modelUrl(path), (e) => reportDownload(path, e.loaded));
