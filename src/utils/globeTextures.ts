import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import * as THREE from 'three';

/* eslint-disable @typescript-eslint/no-require-imports */
const EARTH_DAY_ASSET = require('../../assets/textures/earth-blue-marble.jpg');
const EARTH_NIGHT_ASSET = require('../../assets/textures/earth-night.jpg');
const EARTH_BUMP_ASSET = require('../../assets/textures/earth-topology.png');
const EARTH_SPECULAR_ASSET = require('../../assets/textures/earth-water.png');
/* eslint-enable @typescript-eslint/no-require-imports */

export interface EarthTextureBundle {
  dayMap: THREE.Texture | null;
  nightMap: THREE.Texture | null;
  bumpMap: THREE.Texture | null;
  specularMap: THREE.Texture | null;
}

function resolveWebAssetUri(moduleRef: unknown): string | null {
  if (typeof moduleRef === 'string') return moduleRef;
  if (
    moduleRef &&
    typeof moduleRef === 'object' &&
    'uri' in moduleRef &&
    typeof (moduleRef as { uri?: unknown }).uri === 'string'
  ) {
    return (moduleRef as { uri: string }).uri;
  }
  if (
    moduleRef &&
    typeof moduleRef === 'object' &&
    'default' in moduleRef &&
    typeof (moduleRef as { default?: unknown }).default === 'string'
  ) {
    return (moduleRef as { default: string }).default;
  }
  try {
    const asset = Asset.fromModule(moduleRef as number);
    return asset.uri || asset.localUri || null;
  } catch {
    return null;
  }
}

async function loadSingleTexture(
  moduleRef: unknown,
  options: { isColorMap: boolean; maxAnisotropy: number }
): Promise<THREE.Texture | null> {
  try {
    if (Platform.OS === 'web') {
      const uri = resolveWebAssetUri(moduleRef);
      if (!uri) return null;

      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      const texture = await loader.loadAsync(uri);
      texture.colorSpace = options.isColorMap
        ? THREE.SRGBColorSpace
        : THREE.NoColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.anisotropy = Math.min(8, options.maxAnisotropy || 1);
      texture.needsUpdate = true;
      return texture;
    }

    // Native Android & iOS (expo-gl): extract local asset URI and upload directly via EXGL texImage2D
    const asset = Asset.fromModule(moduleRef as number);
    if (!asset.localUri) {
      await asset.downloadAsync();
    }
    const localUri = asset.localUri ?? asset.uri;
    if (!localUri) return null;

    const texture = new THREE.Texture();
    // Expo GL's native texImage2D inspects `{ localUri }` on the image payload
    (texture as unknown as { image: unknown }).image = {
      localUri,
      uri: localUri,
      width: asset.width ?? 2048,
      height: asset.height ?? 1024,
    };
    texture.colorSpace = options.isColorMap
      ? THREE.SRGBColorSpace
      : THREE.NoColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.flipY = true;
    texture.needsUpdate = true;
    return texture;
  } catch {
    return null;
  }
}

/**
 * Loads bundled offline NASA Blue Marble (day), Black Marble (night),
 * topology relief bump map, and ocean specular mask across Web, Android, and iOS.
 */
export async function loadEarthTexturesAsync(
  maxAnisotropy = 4
): Promise<EarthTextureBundle> {
  const [dayMap, nightMap, bumpMap, specularMap] = await Promise.all([
    loadSingleTexture(EARTH_DAY_ASSET, { isColorMap: true, maxAnisotropy }),
    loadSingleTexture(EARTH_NIGHT_ASSET, { isColorMap: true, maxAnisotropy }),
    loadSingleTexture(EARTH_BUMP_ASSET, { isColorMap: false, maxAnisotropy }),
    loadSingleTexture(EARTH_SPECULAR_ASSET, { isColorMap: false, maxAnisotropy }),
  ]);

  return { dayMap, nightMap, bumpMap, specularMap };
}

/**
 * Generates a crisp anti-aliased circular sprite DataTexture (works identically
 * on both Web and native expo-gl without DOM Canvas dependencies).
 */
export function createCircularDotTexture(size = 32): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const center = (size - 1) / 2;
  const maxR = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - center;
      const dy = y - center;
      const dist = Math.sqrt(dx * dx + dy * dy) / maxR;
      const idx = (y * size + x) * 4;

      // Soft anti-aliased white circle with crisp core
      let alpha = 0;
      if (dist <= 0.55) {
        alpha = 255;
      } else if (dist < 0.96) {
        const t = (dist - 0.55) / (0.96 - 0.55);
        alpha = Math.round(255 * Math.pow(1 - t, 1.8));
      }

      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
