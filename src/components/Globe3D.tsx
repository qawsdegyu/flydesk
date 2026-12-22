import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';
import * as Haptics from 'expo-haptics';
import { Compass, Moon, Navigation, Share2, Sun } from 'lucide-react-native';
import type { Country } from '../types';
import {
  COUNTRIES,
  MAJOR_GLOBE_HUB_CODES,
  findNearestCountry,
} from '../data/countries';
import { latLngToVector3, vector3ToLatLng } from '../utils/flightMath';
import {
  createCircularDotTexture,
  loadEarthTexturesAsync,
  type EarthTextureBundle,
} from '../utils/globeTextures';
import { COLORS, FONTS } from '../theme/theme';

export type EarthVisualMode = 'day' | 'night';

interface ProjectedGlobeLabel {
  key: string;
  country?: Country;
  label: string;
  subLabel?: string;
  x: number;
  y: number;
  kind: 'origin' | 'dest' | 'country';
}

interface Globe3DProps {
  originLat: number;
  originLng: number;
  originCity?: string;
  selectedCountry: Country | null;
  onSelectCountry: (country: Country) => void;
  /** Optional flight progress (0..1) when rendered inside In-Flight view */
  flightProgress?: number;
  /** Disable tap picking when used purely as live in-flight visualizer */
  interactivePick?: boolean;
  /** Show compact Day/Night satellite imagery switch in corner */
  showModeToggle?: boolean;
  /** Show Arabic country names projected directly onto Earth */
  showCountryLabels?: boolean;
  /** Automatically keep camera tracking the live airplane during flight */
  followPlane?: boolean;
  /** Optional Share action inside the globe HUD corner */
  onSharePress?: () => void;
  /** Notifies parent ScrollView to pause vertical scrolling while rotating Earth */
  onInteractionChange?: (dragging: boolean) => void;
  height?: number;
}

const GLOBE_RADIUS = 1.0;
const DEFAULT_CAMERA_Z = 3.12;
const MIN_CAMERA_Z = 1.85;
const MAX_CAMERA_Z = 4.45;
const ARC_SAMPLES = 72;

/**
 * Computes exact XYZ Euler rotation so (lat, lng) faces the camera at (0, 0, +Z).
 */
function latLngToTargetRotation(lat: number, lng: number): { x: number; y: number } {
  const radLat = (lat * Math.PI) / 180;
  const radLng = (lng * Math.PI) / 180;
  return {
    x: Math.max(-1.45, Math.min(1.45, radLat)),
    y: -radLng - Math.PI / 2,
  };
}

/**
 * Normalizes angular delta into [-PI, PI] so camera rotation always takes shortest path.
 */
function shortestAngleDelta(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Subtle Fresnel atmospheric rim shader around the planet horizon.
 */
function createAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uGlowColor: { value: new THREE.Color(0x60a5fa) },
      uIntensity: { value: 0.68 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uGlowColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vec3 viewDir = normalize(vViewPosition);
        float rim = 1.0 - max(0.0, dot(viewDir, -vNormal));
        float glow = pow(rim, 3.6) * uIntensity;
        gl_FragColor = vec4(uGlowColor, glow);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Builds a sleek miniature 3D commercial airliner facing +Z with tail fin along +Y.
 */
function createAirplaneGroup(): { group: THREE.Group; beaconMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhongMaterial({
    color: 0xf8fafc,
    emissive: 0x1e293b,
    shininess: 40,
  });
  const wingMat = new THREE.MeshPhongMaterial({
    color: 0xe2e8f0,
    emissive: 0x0f172a,
    shininess: 30,
  });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  // Fuselage aligned along +Z
  const fuselageGeo = new THREE.CylinderGeometry(0.0075, 0.0062, 0.052, 10);
  fuselageGeo.rotateX(Math.PI / 2);
  group.add(new THREE.Mesh(fuselageGeo, bodyMat));

  // Nose cone facing +Z
  const noseGeo = new THREE.ConeGeometry(0.0075, 0.018, 10);
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, bodyMat);
  nose.position.set(0, 0, 0.034);
  group.add(nose);

  // Swept main wings (left & right)
  const wingGeo = new THREE.BoxGeometry(0.038, 0.0022, 0.014);
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(-0.021, 0, -0.002);
  leftWing.rotation.y = 0.28;
  group.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0.021, 0, -0.002);
  rightWing.rotation.y = -0.28;
  group.add(rightWing);

  // Horizontal stabilizers
  const hTailGeo = new THREE.BoxGeometry(0.024, 0.0018, 0.008);
  const hTail = new THREE.Mesh(hTailGeo, wingMat);
  hTail.position.set(0, 0.002, -0.024);
  group.add(hTail);

  // Vertical tail fin
  const vTailGeo = new THREE.BoxGeometry(0.0022, 0.017, 0.013);
  const vTail = new THREE.Mesh(vTailGeo, tailMat);
  vTail.position.set(0, 0.01, -0.022);
  vTail.rotation.x = -0.26;
  group.add(vTail);

  // Anti-collision beacon on top
  const beaconGeo = new THREE.SphereGeometry(0.005, 8, 8);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, 0.01, 0.004);
  group.add(beacon);

  return { group, beaconMat };
}

export const Globe3D: React.FC<Globe3DProps> = ({
  originLat,
  originLng,
  originCity = 'موقعي',
  selectedCountry,
  onSelectCountry,
  flightProgress,
  interactivePick = true,
  showModeToggle = true,
  showCountryLabels = true,
  followPlane = false,
  onSharePress,
  onInteractionChange,
  height = 360,
}) => {
  const layoutRef = useRef({ width: 360, height });
  const mountedRef = useRef(true);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [earthMode, setEarthMode] = useState<EarthVisualMode>('day');
  const [texturesReady, setTexturesReady] = useState(false);
  const [autoFollowActive, setAutoFollowActive] = useState(followPlane);
  const [visibleLabels, setVisibleLabels] = useState<ProjectedGlobeLabel[]>([]);

  const rafRef = useRef<number | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const texturesRef = useRef<EarthTextureBundle | null>(null);

  // Refs for Three.js objects
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const globeGroupRef = useRef<THREE.Group | null>(null);
  const earthSphereRef = useRef<THREE.Mesh | null>(null);
  const earthMaterialRef = useRef<THREE.MeshPhongMaterial | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const atmoMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const originMarkerRef = useRef<THREE.Mesh | null>(null);
  const originHaloRef = useRef<THREE.Mesh | null>(null);
  const destMarkerRef = useRef<THREE.Mesh | null>(null);
  const destHaloRef = useRef<THREE.Mesh | null>(null);
  const flownArcMeshRef = useRef<THREE.Mesh | null>(null);
  const remainingArcMeshRef = useRef<THREE.Mesh | null>(null);
  const planeGroupRef = useRef<THREE.Group | null>(null);
  const planeBeaconMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const arcCurveRef = useRef<THREE.QuadraticBezierCurve3 | null>(null);
  const lastSplitProgressRef = useRef<number>(-1);

  // Precomputed 3D surface positions for all countries
  const countryVectors = useMemo(
    () =>
      COUNTRIES.map((country) => {
        const p = latLngToVector3(country.lat, country.lng, GLOBE_RADIUS + 0.015);
        return {
          country,
          vec: new THREE.Vector3(p.x, p.y, p.z),
          isMajor: MAJOR_GLOBE_HUB_CODES.has(country.code),
        };
      }),
    []
  );

  // Mutable animation & gesture state
  const rotationRef = useRef(latLngToTargetRotation(originLat, originLng));
  const targetRotationRef = useRef<{ x: number; y: number } | null>(null);
  const velocityRef = useRef({ x: 0, y: 0 });
  const cameraZRef = useRef(DEFAULT_CAMERA_Z);
  const isDraggingRef = useRef(false);
  const touchStartRef = useRef({ x: 0, y: 0, time: 0 });
  const lastTouchRef = useRef({ x: 0, y: 0 });
  const lastPinchDistRef = useRef<number | null>(null);
  const flightProgressRef = useRef<number | undefined>(flightProgress);
  const selectedCountryRef = useRef<Country | null>(selectedCountry);
  const originRef = useRef({ lat: originLat, lng: originLng, city: originCity });
  const earthModeRef = useRef<EarthVisualMode>(earthMode);
  const showLabelsRef = useRef<boolean>(showCountryLabels);
  const autoFollowRef = useRef<boolean>(autoFollowActive);
  const onSelectRef = useRef(onSelectCountry);
  const onInteractionChangeRef = useRef(onInteractionChange);

  useEffect(() => {
    onSelectRef.current = onSelectCountry;
  }, [onSelectCountry]);

  useEffect(() => {
    onInteractionChangeRef.current = onInteractionChange;
  }, [onInteractionChange]);

  useEffect(() => {
    flightProgressRef.current = flightProgress;
  }, [flightProgress]);

  useEffect(() => {
    selectedCountryRef.current = selectedCountry;
  }, [selectedCountry]);

  useEffect(() => {
    originRef.current = { lat: originLat, lng: originLng, city: originCity };
  }, [originCity, originLat, originLng]);

  useEffect(() => {
    showLabelsRef.current = showCountryLabels;
  }, [showCountryLabels]);

  useEffect(() => {
    autoFollowRef.current = autoFollowActive;
  }, [autoFollowActive]);

  useEffect(() => {
    setAutoFollowActive(followPlane);
  }, [followPlane]);

  const applyEarthVisualMode = useRef((mode: EarthVisualMode) => {
    const mat = earthMaterialRef.current;
    const bundle = texturesRef.current;
    if (!mat || !bundle) return;

    if (mode === 'night' && bundle.nightMap) {
      mat.map = bundle.nightMap;
      mat.emissiveMap = bundle.nightMap;
      mat.emissive = new THREE.Color(0xffe4b0);
      mat.emissiveIntensity = 0.65;
      mat.bumpMap = bundle.bumpMap;
      mat.bumpScale = 0.014;
      mat.specularMap = bundle.specularMap;
      mat.specular = new THREE.Color(0x162744);
      mat.shininess = 10;
      mat.color = new THREE.Color(0xdbeafe);
      if (ambientLightRef.current) ambientLightRef.current.intensity = 1.65;
      if (sunLightRef.current) sunLightRef.current.intensity = 0.85;
      if (atmoMaterialRef.current) {
        atmoMaterialRef.current.uniforms.uGlowColor.value.set(0x3b82f6);
        atmoMaterialRef.current.uniforms.uIntensity.value = 0.52;
      }
    } else if (bundle.dayMap) {
      mat.map = bundle.dayMap;
      mat.emissiveMap = null;
      mat.emissive = new THREE.Color(0x06101f);
      mat.emissiveIntensity = 0.22;
      mat.bumpMap = bundle.bumpMap;
      mat.bumpScale = 0.026;
      mat.specularMap = bundle.specularMap;
      mat.specular = new THREE.Color(0x2d5a8a);
      mat.shininess = 18;
      mat.color = new THREE.Color(0xffffff);
      if (ambientLightRef.current) ambientLightRef.current.intensity = 1.25;
      if (sunLightRef.current) sunLightRef.current.intensity = 1.5;
      if (atmoMaterialRef.current) {
        atmoMaterialRef.current.uniforms.uGlowColor.value.set(0x60a5fa);
        atmoMaterialRef.current.uniforms.uIntensity.value = 0.72;
      }
    }
    mat.needsUpdate = true;
  });

  useEffect(() => {
    earthModeRef.current = earthMode;
    applyEarthVisualMode.current(earthMode);
  }, [earthMode]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      try {
        const b = texturesRef.current;
        b?.dayMap?.dispose();
        b?.nightMap?.dispose();
        b?.bumpMap?.dispose();
        b?.specularMap?.dispose();
        rendererRef.current?.dispose();
      } catch {
        // Safe cleanup
      }
    };
  }, []);

  // Rebuilds flown (gold) + remaining (cyan) progressive route tubes cleanly
  const rebuildSplitArcTubes = useRef((progressT: number) => {
    const globeGroup = globeGroupRef.current;
    const curve = arcCurveRef.current;
    if (!globeGroup || !curve) return;

    if (flownArcMeshRef.current) {
      globeGroup.remove(flownArcMeshRef.current);
      flownArcMeshRef.current.geometry.dispose();
      (flownArcMeshRef.current.material as THREE.Material).dispose();
      flownArcMeshRef.current = null;
    }
    if (remainingArcMeshRef.current) {
      globeGroup.remove(remainingArcMeshRef.current);
      remainingArcMeshRef.current.geometry.dispose();
      (remainingArcMeshRef.current.material as THREE.Material).dispose();
      remainingArcMeshRef.current = null;
    }

    const clamped = Math.max(0.015, Math.min(0.99, progressT));
    const flownSteps = Math.max(4, Math.round(ARC_SAMPLES * clamped));
    const remSteps = Math.max(4, ARC_SAMPLES - flownSteps + 2);

    // 1. Flown Arc (Bright Aviation Gold)
    const flownPts: THREE.Vector3[] = [];
    for (let i = 0; i <= flownSteps; i++) {
      const u = (i / flownSteps) * clamped;
      flownPts.push(curve.getPoint(u));
    }
    if (flownPts.length >= 2) {
      const flownCurve = new THREE.CatmullRomCurve3(flownPts);
      const flownGeo = new THREE.TubeGeometry(flownCurve, Math.max(8, flownSteps), 0.0074, 8, false);
      const flownMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.96,
      });
      const flownMesh = new THREE.Mesh(flownGeo, flownMat);
      globeGroup.add(flownMesh);
      flownArcMeshRef.current = flownMesh;
    }

    // 2. Remaining Arc (Sky Blue)
    if (clamped < 0.985) {
      const remPts: THREE.Vector3[] = [];
      for (let i = 0; i <= remSteps; i++) {
        const u = clamped + (i / remSteps) * (1 - clamped);
        remPts.push(curve.getPoint(Math.min(1, u)));
      }
      if (remPts.length >= 2) {
        const remCurve = new THREE.CatmullRomCurve3(remPts);
        const remGeo = new THREE.TubeGeometry(remCurve, Math.max(8, remSteps), 0.0046, 8, false);
        const remMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.58,
        });
        const remMesh = new THREE.Mesh(remGeo, remMat);
        globeGroup.add(remMesh);
        remainingArcMeshRef.current = remMesh;
      }
    }
  });

  // Update 3D route & origin/destination markers when route changes
  const rebuildFlightRoute = useRef(() => {});
  rebuildFlightRoute.current = () => {
    const globeGroup = globeGroupRef.current;
    if (!globeGroup) return;

    const originPos = latLngToVector3(originLat, originLng, GLOBE_RADIUS + 0.018);
    const originVec = new THREE.Vector3(originPos.x, originPos.y, originPos.z);
    if (originMarkerRef.current) {
      originMarkerRef.current.position.copy(originVec);
    }
    if (originHaloRef.current) {
      const haloPos = latLngToVector3(originLat, originLng, GLOBE_RADIUS + 0.025);
      originHaloRef.current.position.set(haloPos.x, haloPos.y, haloPos.z);
      originHaloRef.current.lookAt(originVec.clone().multiplyScalar(2));
    }

    if (!selectedCountry) {
      if (flownArcMeshRef.current) {
        globeGroup.remove(flownArcMeshRef.current);
        flownArcMeshRef.current.geometry.dispose();
        (flownArcMeshRef.current.material as THREE.Material).dispose();
        flownArcMeshRef.current = null;
      }
      if (remainingArcMeshRef.current) {
        globeGroup.remove(remainingArcMeshRef.current);
        remainingArcMeshRef.current.geometry.dispose();
        (remainingArcMeshRef.current.material as THREE.Material).dispose();
        remainingArcMeshRef.current = null;
      }
      if (destMarkerRef.current) destMarkerRef.current.visible = false;
      if (destHaloRef.current) destHaloRef.current.visible = false;
      if (planeGroupRef.current) planeGroupRef.current.visible = false;
      arcCurveRef.current = null;
      lastSplitProgressRef.current = -1;
      return;
    }

    const destPos = latLngToVector3(
      selectedCountry.lat,
      selectedCountry.lng,
      GLOBE_RADIUS + 0.019
    );
    const destVec = new THREE.Vector3(destPos.x, destPos.y, destPos.z);

    if (destMarkerRef.current) {
      destMarkerRef.current.visible = true;
      destMarkerRef.current.position.copy(destVec);
    }

    if (destHaloRef.current) {
      destHaloRef.current.visible = true;
      const destHaloPos = latLngToVector3(
        selectedCountry.lat,
        selectedCountry.lng,
        GLOBE_RADIUS + 0.026
      );
      destHaloRef.current.position.set(destHaloPos.x, destHaloPos.y, destHaloPos.z);
      destHaloRef.current.lookAt(destVec.clone().multiplyScalar(2));
    }

    // Adaptive Great-Circle arc height
    const chordLength = originVec.distanceTo(destVec);
    const arcAltitude = Math.min(0.56, Math.max(0.08, chordLength * 0.3));
    const midPoint = originVec.clone().add(destVec).multiplyScalar(0.5);
    if (midPoint.lengthSq() < 0.0001) {
      midPoint.set(0, 1, 0);
    }
    midPoint.normalize().multiplyScalar(GLOBE_RADIUS + arcAltitude);

    const curve = new THREE.QuadraticBezierCurve3(originVec, midPoint, destVec);
    arcCurveRef.current = curve;
    lastSplitProgressRef.current = -1;

    const initialT =
      typeof flightProgressRef.current === 'number'
        ? flightProgressRef.current
        : 0.99;
    rebuildSplitArcTubes.current(initialT);
    lastSplitProgressRef.current = initialT;

    if (planeGroupRef.current) {
      planeGroupRef.current.visible = true;
    }

    // Center camera neatly on plane (if live flight) or midpoint of corridor (if pre-flight)
    const focusVec =
      typeof flightProgressRef.current === 'number'
        ? curve.getPoint(Math.max(0.01, Math.min(0.99, flightProgressRef.current)))
        : midPoint;
    const focusLatLng = vector3ToLatLng(
      focusVec.x,
      focusVec.y,
      focusVec.z,
      focusVec.length()
    );
    targetRotationRef.current = latLngToTargetRotation(focusLatLng.lat, focusLatLng.lng);
  };

  useEffect(() => {
    rebuildFlightRoute.current();
  }, [originLat, originLng, selectedCountry]);

  const handleRecenterOnPlane = () => {
    const curve = arcCurveRef.current;
    if (curve) {
      const t =
        typeof flightProgressRef.current === 'number'
          ? Math.max(0.01, Math.min(0.99, flightProgressRef.current))
          : 0.5;
      const focusVec = curve.getPoint(t);
      const focusLatLng = vector3ToLatLng(
        focusVec.x,
        focusVec.y,
        focusVec.z,
        focusVec.length()
      );
      targetRotationRef.current = latLngToTargetRotation(focusLatLng.lat, focusLatLng.lng);
    } else {
      targetRotationRef.current = latLngToTargetRotation(originLat, originLng);
    }
    setAutoFollowActive(true);
  };

  const handleTapRaycast = (locationX: number, locationY: number) => {
    if (!interactivePick) return;
    const camera = cameraRef.current;
    const earth = earthSphereRef.current;
    const globeGroup = globeGroupRef.current;
    if (!camera || !earth || !globeGroup) return;

    const { width, height: h } = layoutRef.current;
    if (width <= 0 || h <= 0) return;

    const ndcX = (locationX / width) * 2 - 1;
    const ndcY = -(locationY / h) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    const hits = raycaster.intersectObject(earth, false);
    if (hits.length === 0) return;

    const localHit = globeGroup.worldToLocal(hits[0].point.clone());
    const { lat, lng } = vector3ToLatLng(
      localHit.x,
      localHit.y,
      localHit.z,
      GLOBE_RADIUS
    );

    const pickedCountry = findNearestCountry(lat, lng);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onSelectRef.current(pickedCountry);
  };

  const getTouchDistance = (evt: GestureResponderEvent): number | null => {
    const touches = evt.nativeEvent.touches;
    if (!touches || touches.length < 2) return null;
    const dx = touches[0].pageX - touches[1].pageX;
    const dy = touches[0].pageY - touches[1].pageY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          isDraggingRef.current = true;
          onInteractionChangeRef.current?.(true);
          targetRotationRef.current = null;
          if (autoFollowRef.current) {
            setAutoFollowActive(false);
          }
          velocityRef.current = { x: 0, y: 0 };
          const { pageX, pageY } = evt.nativeEvent;
          touchStartRef.current = { x: pageX, y: pageY, time: Date.now() };
          lastTouchRef.current = { x: pageX, y: pageY };
          lastPinchDistRef.current = getTouchDistance(evt);
        },
        onPanResponderMove: (evt) => {
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) {
            const dist = getTouchDistance(evt);
            if (dist !== null && lastPinchDistRef.current !== null) {
              const delta = lastPinchDistRef.current - dist;
              cameraZRef.current = Math.max(
                MIN_CAMERA_Z,
                Math.min(MAX_CAMERA_Z, cameraZRef.current + delta * 0.0065)
              );
            }
            lastPinchDistRef.current = dist;
            return;
          }

          lastPinchDistRef.current = null;
          const { pageX, pageY } = evt.nativeEvent;
          const dx = pageX - lastTouchRef.current.x;
          const dy = pageY - lastTouchRef.current.y;
          lastTouchRef.current = { x: pageX, y: pageY };

          const zoomFactor = cameraZRef.current / DEFAULT_CAMERA_Z;
          const rotSpeed = 0.0062 * zoomFactor;
          rotationRef.current.y += dx * rotSpeed;
          rotationRef.current.x = Math.max(
            -1.45,
            Math.min(1.45, rotationRef.current.x + dy * rotSpeed)
          );
          velocityRef.current = { x: dy * rotSpeed * 0.42, y: dx * rotSpeed * 0.42 };
        },
        onPanResponderRelease: (evt) => {
          isDraggingRef.current = false;
          onInteractionChangeRef.current?.(false);
          lastPinchDistRef.current = null;

          const { pageX, pageY, locationX, locationY } = evt.nativeEvent;
          const movedDist = Math.hypot(
            pageX - touchStartRef.current.x,
            pageY - touchStartRef.current.y
          );
          const elapsed = Date.now() - touchStartRef.current.time;

          if (movedDist < 10 && elapsed < 360) {
            handleTapRaycast(locationX, locationY);
          }
        },
        onPanResponderTerminate: () => {
          isDraggingRef.current = false;
          onInteractionChangeRef.current?.(false);
          lastPinchDistRef.current = null;
        },
      }),
    [interactivePick]
  );

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    try {
      const width = gl.drawingBufferWidth || Math.max(300, layoutRef.current.width);
      const h = gl.drawingBufferHeight || Math.max(300, layoutRef.current.height);

      const realCanvas = (gl as unknown as { canvas?: HTMLCanvasElement }).canvas;
      const canvasShim =
        realCanvas ??
        ({
          width,
          height: h,
          clientWidth: width,
          clientHeight: h,
          style: {},
          addEventListener: () => {},
          removeEventListener: () => {},
        } as unknown as HTMLCanvasElement);

      const renderer = new THREE.WebGLRenderer({
        canvas: canvasShim,
        context: gl as unknown as WebGLRenderingContext,
        antialias: true,
        alpha: true,
      });
      renderer.setSize(width, h, false);
      renderer.setClearColor(0x0b0d12, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      rendererRef.current = renderer;

      const scene = new THREE.Scene();

      const camera = new THREE.PerspectiveCamera(40, width / h, 0.1, 100);
      camera.position.z = cameraZRef.current;
      cameraRef.current = camera;

      // Studio Orbital Lighting Rig
      const ambientLight = new THREE.AmbientLight(0xffffff, 1.25);
      ambientLightRef.current = ambientLight;
      scene.add(ambientLight);

      const sunLight = new THREE.DirectionalLight(0xfffcf5, 1.5);
      sunLight.position.set(4.5, 2.6, 5.2);
      sunLightRef.current = sunLight;
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
      rimLight.position.set(-4.5, -1.8, -3.5);
      scene.add(rimLight);

      // Deep-space starfield
      const starDotTexture = createCircularDotTexture(24);
      const starPositions = new Float32Array(260 * 3);
      for (let i = 0; i < 260; i++) {
        const r = 8 + Math.random() * 12;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        starPositions[i * 3 + 2] = r * Math.cos(phi);
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      const starMat = new THREE.PointsMaterial({
        color: 0xcbd5e1,
        size: 0.045,
        map: starDotTexture,
        alphaTest: 0.05,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const stars = new THREE.Points(starGeo, starMat);
      scene.add(stars);

      // Master rotating Earth Group
      const globeGroup = new THREE.Group();
      globeGroup.rotation.order = 'XYZ';
      globeGroupRef.current = globeGroup;
      scene.add(globeGroup);

      // 1. High-Res Photorealistic NASA Earth Sphere
      const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 72, 72);
      const earthMat = new THREE.MeshPhongMaterial({
        color: 0x162b4d,
        emissive: 0x071122,
        specular: 0x2d5a8a,
        shininess: 18,
      });
      earthMaterialRef.current = earthMat;
      const earthMesh = new THREE.Mesh(earthGeo, earthMat);
      earthSphereRef.current = earthMesh;
      globeGroup.add(earthMesh);

      // 2. Realistic Fresnel Orbital Atmosphere Halo
      const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.055, 48, 48);
      const atmoMat = createAtmosphereMaterial();
      atmoMaterialRef.current = atmoMat;
      globeGroup.add(new THREE.Mesh(atmoGeo, atmoMat));

      // 3. Smooth Circular Airport Beacons (~115+ world countries & hubs)
      const cityDotTexture = createCircularDotTexture(32);
      const beaconPositions = new Float32Array(COUNTRIES.length * 3);
      COUNTRIES.forEach((country, idx) => {
        const p = latLngToVector3(country.lat, country.lng, GLOBE_RADIUS + 0.012);
        beaconPositions[idx * 3] = p.x;
        beaconPositions[idx * 3 + 1] = p.y;
        beaconPositions[idx * 3 + 2] = p.z;
      });
      const beaconGeo = new THREE.BufferGeometry();
      beaconGeo.setAttribute('position', new THREE.BufferAttribute(beaconPositions, 3));
      const beaconMat = new THREE.PointsMaterial({
        color: 0xf8fafc,
        size: 0.036,
        map: cityDotTexture,
        alphaTest: 0.08,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      globeGroup.add(new THREE.Points(beaconGeo, beaconMat));

      // 4. Student Origin GPS Beacon (Aviation Amber)
      const originGeo = new THREE.SphereGeometry(0.022, 16, 16);
      const originMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const originMarker = new THREE.Mesh(originGeo, originMat);
      originMarkerRef.current = originMarker;
      globeGroup.add(originMarker);

      const originHaloGeo = new THREE.RingGeometry(0.032, 0.044, 32);
      const originHaloMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const originHalo = new THREE.Mesh(originHaloGeo, originHaloMat);
      originHaloRef.current = originHalo;
      globeGroup.add(originHalo);

      // 5. Destination Selected Marker (Aviation Blue)
      const destGeo = new THREE.SphereGeometry(0.024, 16, 16);
      const destMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
      const destMarker = new THREE.Mesh(destGeo, destMat);
      destMarker.visible = false;
      destMarkerRef.current = destMarker;
      globeGroup.add(destMarker);

      const haloGeo = new THREE.RingGeometry(0.036, 0.052, 32);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const destHalo = new THREE.Mesh(haloGeo, haloMat);
      destHalo.visible = false;
      destHaloRef.current = destHalo;
      globeGroup.add(destHalo);

      // 6. Sculpted 3D Commercial Airliner Group
      const { group: planeGroup, beaconMat: planeBeaconMat } = createAirplaneGroup();
      planeGroup.visible = false;
      planeGroupRef.current = planeGroup;
      planeBeaconMatRef.current = planeBeaconMat;
      globeGroup.add(planeGroup);

      // Center cleanly on student's real GPS location at boot
      rotationRef.current = latLngToTargetRotation(originLat, originLng);
      rebuildFlightRoute.current();

      // Load real bundled NASA satellite textures asynchronously (offline-first)
      const maxAniso = renderer.capabilities.getMaxAnisotropy?.() ?? 4;
      void loadEarthTexturesAsync(maxAniso).then((bundle) => {
        if (!mountedRef.current) {
          bundle.dayMap?.dispose();
          bundle.nightMap?.dispose();
          bundle.bumpMap?.dispose();
          bundle.specularMap?.dispose();
          return;
        }
        texturesRef.current = bundle;
        applyEarthVisualMode.current(earthModeRef.current);
        setTexturesReady(Boolean(bundle.dayMap || bundle.nightMap));
      });

      const tmpVec = new THREE.Vector3();
      const camDir = new THREE.Vector3();
      const surfNormal = new THREE.Vector3();
      const rightAxis = new THREE.Vector3();
      const orthoUp = new THREE.Vector3();
      const rotMat = new THREE.Matrix4();
      let animTime = 0;
      let lastLabelSyncMs = 0;
      let prevLabelSig = '';

      const renderLoop = () => {
        if (!mountedRef.current) return;
        rafRef.current = requestAnimationFrame(renderLoop);
        animTime += 0.016;

        const curW = layoutRef.current.width;
        const curH = layoutRef.current.height;
        if (curW > 0 && curH > 0) {
          const nextAspect = curW / curH;
          if (Math.abs(camera.aspect - nextAspect) > 0.02) {
            camera.aspect = nextAspect;
            camera.updateProjectionMatrix();
          }
        }

        camera.position.z += (cameraZRef.current - camera.position.z) * 0.14;

        // Determine active aircraft curve progress
        const curve = arcCurveRef.current;
        const hasLiveProgress = typeof flightProgressRef.current === 'number';
        const planeT = curve
          ? hasLiveProgress
            ? Math.max(0.01, Math.min(0.995, flightProgressRef.current as number))
            : (animTime * 0.18) % 1
          : 0;

        // Progressive Split Arc update during active flight
        if (curve && hasLiveProgress) {
          if (Math.abs(planeT - lastSplitProgressRef.current) >= 0.005) {
            rebuildSplitArcTubes.current(planeT);
            lastSplitProgressRef.current = planeT;
          }
        }

        // Camera follow & gentle orbital drift
        if (!isDraggingRef.current) {
          if (autoFollowRef.current && curve && hasLiveProgress) {
            const pVec = curve.getPoint(planeT);
            const pLatLng = vector3ToLatLng(pVec.x, pVec.y, pVec.z, pVec.length());
            const desired = latLngToTargetRotation(pLatLng.lat, pLatLng.lng);
            rotationRef.current.x += (desired.x - rotationRef.current.x) * 0.04;
            rotationRef.current.y += shortestAngleDelta(rotationRef.current.y, desired.y) * 0.04;
          } else if (targetRotationRef.current) {
            rotationRef.current.x +=
              (targetRotationRef.current.x - rotationRef.current.x) * 0.09;
            rotationRef.current.y +=
              shortestAngleDelta(rotationRef.current.y, targetRotationRef.current.y) * 0.09;
            if (
              Math.abs(targetRotationRef.current.x - rotationRef.current.x) < 0.004 &&
              Math.abs(shortestAngleDelta(rotationRef.current.y, targetRotationRef.current.y)) <
                0.004
            ) {
              targetRotationRef.current = null;
            }
          } else {
            rotationRef.current.x = Math.max(
              -1.45,
              Math.min(1.45, rotationRef.current.x + velocityRef.current.x)
            );
            rotationRef.current.y += velocityRef.current.y;
            velocityRef.current.x *= 0.93;
            velocityRef.current.y = velocityRef.current.y * 0.94 + 0.00018;
          }
        }

        globeGroup.rotation.x = rotationRef.current.x;
        globeGroup.rotation.y = rotationRef.current.y;
        globeGroup.updateMatrixWorld();
        stars.rotation.y += 0.00018;

        // Subtle pulse on Origin & Destination rings
        const originPulse = 1 + 0.2 * Math.sin(animTime * 3.0);
        originHalo.scale.set(originPulse, originPulse, 1);

        if (destHalo.visible) {
          const pulse = 1 + 0.32 * Math.sin(animTime * 4.2);
          destHalo.scale.set(pulse, pulse, 1);
          haloMat.opacity = 0.45 + 0.45 * Math.cos(animTime * 4.2);
        }

        // Orient & move 3D Airliner tangentially along the Great-Circle arc
        if (curve && planeGroup.visible) {
          const pos = curve.getPoint(planeT);
          const forward = curve.getTangent(planeT).normalize();
          surfNormal.copy(pos).normalize();
          rightAxis.crossVectors(surfNormal, forward);
          if (rightAxis.lengthSq() < 0.0001) {
            rightAxis.set(1, 0, 0);
          } else {
            rightAxis.normalize();
          }
          orthoUp.crossVectors(forward, rightAxis).normalize();
          rotMat.makeBasis(rightAxis, orthoUp, forward);

          planeGroup.position.copy(pos);
          planeGroup.quaternion.setFromRotationMatrix(rotMat);

          // Scale airplane subtly with zoom & pulse aviation strobe
          const planeScale = hasLiveProgress ? 1.18 : 0.96;
          planeGroup.scale.setScalar(planeScale);
          if (planeBeaconMatRef.current) {
            planeBeaconMatRef.current.color.setHex(
              Math.sin(animTime * 8) > 0.2 ? 0xfacc15 : 0xfef08a
            );
          }
        }

        renderer.render(scene, camera);
        if (typeof gl.endFrameEXP === 'function') {
          gl.endFrameEXP();
        }

        // Project visible front-facing Arabic country labels onto overlay (~12 fps throttled)
        const nowMs = Date.now();
        if (showLabelsRef.current && curW > 40 && curH > 40 && nowMs - lastLabelSyncMs > 75) {
          lastLabelSyncMs = nowMs;
          camDir.copy(camera.position).normalize();
          const zoomedIn = cameraZRef.current < 2.75;
          const placed: ProjectedGlobeLabel[] = [];
          const selectedCode = selectedCountryRef.current?.code;

          const tryPlaceLabel = (
            key: string,
            localVec: THREE.Vector3,
            label: string,
            kind: ProjectedGlobeLabel['kind'],
            country?: Country,
            subLabel?: string,
            forcePriority = false
          ) => {
            tmpVec.copy(localVec).applyMatrix4(globeGroup.matrixWorld);
            const normalFacing = tmpVec.clone().normalize().dot(camDir);
            if (normalFacing < 0.24) return;

            tmpVec.project(camera);
            const px = (tmpVec.x * 0.5 + 0.5) * curW;
            const py = (-tmpVec.y * 0.5 + 0.5) * curH;

            if (px < 74 || px > curW - 74 || py < 46 || py > curH - 58) return;

            if (!forcePriority) {
              for (const existing of placed) {
                if (Math.abs(px - existing.x) < 76 && Math.abs(py - existing.y) < 25) {
                  return;
                }
              }
            }
            placed.push({ key, country, label, subLabel, x: px, y: py, kind });
          };

          // 1. Always prioritize Selected Destination Country
          if (selectedCountryRef.current) {
            const d = selectedCountryRef.current;
            const p = latLngToVector3(d.lat, d.lng, GLOBE_RADIUS + 0.03);
            tryPlaceLabel(
              `dest-${d.code}`,
              new THREE.Vector3(p.x, p.y, p.z),
              d.nameAr,
              'dest',
              d,
              d.iata,
              true
            );
          }

          // 2. Always show Student Origin Airport
          const org = originRef.current;
          const op = latLngToVector3(org.lat, org.lng, GLOBE_RADIUS + 0.028);
          tryPlaceLabel(
            'origin-home',
            new THREE.Vector3(op.x, op.y, op.z),
            org.city,
            'origin',
            undefined,
            'مغادرة',
            false
          );

          // 3. Project Major World Hubs + Zoomed Regional Countries
          for (const item of countryVectors) {
            if (placed.length >= 13) break;
            if (item.country.code === selectedCode) continue;
            if (!zoomedIn && !item.isMajor) continue;
            tryPlaceLabel(
              item.country.code,
              item.vec,
              item.country.nameAr,
              'country',
              item.country
            );
          }

          const sig = placed
            .map((p) => `${p.key}:${Math.round(p.x / 2)},${Math.round(p.y / 2)}`)
            .join('|');
          if (sig !== prevLabelSig) {
            prevLabelSig = sig;
            setVisibleLabels(placed);
          }
        }
      };

      renderLoop();
    } catch {
      setWebglUnavailable(true);
    }
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height: h } = e.nativeEvent.layout;
    layoutRef.current = { width, height: h };
  };

  const webWheelProps =
    Platform.OS === 'web'
      ? ({
          onWheel: (e: { deltaY: number }) => {
            cameraZRef.current = Math.max(
              MIN_CAMERA_Z,
              Math.min(MAX_CAMERA_Z, cameraZRef.current + e.deltaY * 0.002)
            );
          },
        } as Record<string, unknown>)
      : {};

  if (webglUnavailable) {
    return (
      <View style={[styles.container, styles.fallbackRadar, { height }]}>
        <Text style={styles.fallbackTitle}>رادار الوجهات السريع — SkyDesk</Text>
        <Text style={styles.fallbackSub}>
          اختر أي دولة من القائمة بالأسفل لحساب مسافة ومدة رحلتك الدراسية
        </Text>
        <View style={styles.fallbackGrid}>
          {COUNTRIES.slice(0, 10).map((c) => (
            <TouchableOpacity
              key={c.code}
              onPress={() => onSelectRef.current(c)}
              style={[
                styles.fallbackChip,
                selectedCountry?.code === c.code && styles.fallbackChipActive,
              ]}
            >
              <Text style={styles.fallbackChipText}>{c.nameAr}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { height }]} onLayout={handleLayout}>
      <View
        style={StyleSheet.absoluteFill}
        {...webWheelProps}
        {...panResponder.panHandlers}
      >
        <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      </View>

      {/* Projected Floating Arabic Country Labels directly over 3D Earth */}
      {showCountryLabels && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {visibleLabels.map((item) => {
            const isDest = item.kind === 'dest';
            const isOrigin = item.kind === 'origin';
            const chip = (
              <View
                style={[
                  styles.globeLabelPill,
                  isDest && styles.globeLabelDest,
                  isOrigin && styles.globeLabelOrigin,
                ]}
              >
                <View
                  style={[
                    styles.globeLabelDot,
                    {
                      backgroundColor: isDest
                        ? COLORS.skyCyan
                        : isOrigin
                        ? COLORS.gold
                        : 'rgba(248, 250, 252, 0.72)',
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.globeLabelText,
                    isDest && styles.globeLabelTextDest,
                    isOrigin && styles.globeLabelTextOrigin,
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
                {item.subLabel && (
                  <Text
                    style={[
                      styles.globeLabelSub,
                      isOrigin && { color: COLORS.gold },
                    ]}
                  >
                    {item.subLabel}
                  </Text>
                )}
              </View>
            );

            return (
              <View
                key={item.key}
                pointerEvents="box-none"
                style={[
                  styles.globeLabelAnchor,
                  {
                    left: item.x,
                    top: item.y,
                  },
                ]}
              >
                {item.country && interactivePick ? (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      if (Platform.OS !== 'web') {
                        void Haptics.selectionAsync();
                      }
                      onSelectRef.current(item.country!);
                    }}
                  >
                    {chip}
                  </TouchableOpacity>
                ) : (
                  <View pointerEvents="none">{chip}</View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Top-Left Day/Night Switch + Follow Plane Control */}
      {showModeToggle && texturesReady && (
        <View style={styles.modeToggleWrap}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setEarthMode('day')}
            accessibilityLabel="عرض الكوكب النهاري"
            style={[
              styles.modeBtn,
              earthMode === 'day' && styles.modeBtnActive,
            ]}
          >
            <Sun
              color={earthMode === 'day' ? COLORS.ctaText : COLORS.textSecondary}
              size={13}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.modeBtnText,
                earthMode === 'day' && styles.modeBtnTextActive,
              ]}
            >
              نهاري
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setEarthMode('night')}
            accessibilityLabel="عرض الكوكب الليلي"
            style={[
              styles.modeBtn,
              earthMode === 'night' && styles.modeBtnActive,
            ]}
          >
            <Moon
              color={earthMode === 'night' ? COLORS.ctaText : COLORS.textSecondary}
              size={13}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.modeBtnText,
                earthMode === 'night' && styles.modeBtnTextActive,
              ]}
            >
              ليلي
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Top-Right HUD Controls: Follow Plane + Quick Share */}
      {(typeof flightProgress === 'number' || onSharePress) && (
        <View style={styles.hudRightWrap}>
          {typeof flightProgress === 'number' && (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={handleRecenterOnPlane}
              style={[
                styles.hudActionBtn,
                autoFollowActive && styles.hudActionBtnActive,
              ]}
              accessibilityLabel="تتبع موقع الطائرة"
            >
              {autoFollowActive ? (
                <Navigation color={COLORS.ctaText} size={12} />
              ) : (
                <Compass color={COLORS.skyCyan} size={12} />
              )}
              <Text
                style={[
                  styles.hudActionText,
                  autoFollowActive && { color: COLORS.ctaText },
                ]}
              >
                {autoFollowActive ? 'يتتبع الطائرة' : 'توسيط الطائرة'}
              </Text>
            </TouchableOpacity>
          )}

          {onSharePress && (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={onSharePress}
              style={styles.hudActionBtn}
              accessibilityLabel="مشاركة مسار الكوكب والرحلة"
            >
              <Share2 color={COLORS.textPrimary} size={12} />
              <Text style={styles.hudActionText}>مشاركة</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  globeLabelAnchor: {
    position: 'absolute',
    transform: [{ translateX: -36 }, { translateY: -12 }],
    zIndex: 2,
  },
  globeLabelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(11, 13, 18, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.28)',
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  globeLabelDest: {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderColor: COLORS.skyCyan,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  globeLabelOrigin: {
    backgroundColor: 'rgba(24, 20, 12, 0.88)',
    borderColor: COLORS.gold,
  },
  globeLabelDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  globeLabelText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  globeLabelTextDest: {
    color: COLORS.skyCyan,
    fontSize: 11.5,
  },
  globeLabelTextOrigin: {
    color: COLORS.gold,
  },
  globeLabelSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.mono,
    fontSize: 9.5,
  },
  modeToggleWrap: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    backgroundColor: 'rgba(11, 13, 18, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    borderRadius: 99,
    padding: 3,
    gap: 2,
    zIndex: 4,
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  modeBtnActive: {
    backgroundColor: COLORS.ctaBg,
  },
  modeBtnText: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.semiBold,
    fontSize: 11,
  },
  modeBtnTextActive: {
    color: COLORS.ctaText,
    fontFamily: FONTS.bold,
  },
  hudRightWrap: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    gap: 6,
    zIndex: 4,
  },
  hudActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(11, 13, 18, 0.82)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderAccent,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  hudActionBtnActive: {
    backgroundColor: COLORS.skyCyan,
    borderColor: COLORS.skyCyan,
  },
  hudActionText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  fallbackRadar: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
    backgroundColor: COLORS.bgSecondary,
  },
  fallbackTitle: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 16,
  },
  fallbackSub: {
    color: COLORS.textSecondary,
    fontFamily: FONTS.regular,
    fontSize: 12,
    textAlign: 'center',
  },
  fallbackGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  fallbackChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: COLORS.glass,
  },
  fallbackChipActive: {
    borderColor: COLORS.skyCyan,
    backgroundColor: COLORS.skyCyanSoft,
  },
  fallbackChipText: {
    color: COLORS.textPrimary,
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
});
