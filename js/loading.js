import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const canvas = document.querySelector("#space-scene");
const statusText = document.querySelector("#status-text");
const progressBar = document.querySelector("#progress-bar");
const journeyStatus = document.querySelector(".journey-status");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const minimumLoadTime = reducedMotion ? 500 : 2600;
const startedAt = performance.now();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0, 7);

const ambientLight = new THREE.AmbientLight(0x9ba9d9, 1.8);
const sunLight = new THREE.DirectionalLight(0xffffff, 3.5);
sunLight.position.set(-5, 8, 10);
scene.add(ambientLight, sunLight);

const renderer = new THREE.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const loader = new GLTFLoader();
let earth;
let moon;
let rocket;
let progress = 0;
let finished = false;

function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

function normalizeModel(model, targetSize) {
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const longestSide = Math.max(size.x, size.y, size.z);

  if (longestSide === 0) {
    throw new Error("Modelo 3D sem dimensões válidas.");
  }

  const scale = targetSize / longestSide;
  model.position.sub(center).multiplyScalar(scale);
  model.scale.multiplyScalar(scale);
}

function setProgress(value, label) {
  progress = Math.max(progress, Math.min(value, 100));
  progressBar.style.width = `${progress}%`;
  if (label) statusText.textContent = label;
}

async function loadModels() {
  try {
    setProgress(8, "Preparando a Terra...");
    const earthGltf = await loader.loadAsync(new URL("../Earth.gltf", import.meta.url).href, (event) => {
      if (event.total) setProgress(8 + (event.loaded / event.total) * 32, "Carregando a Terra...");
    });

    earth = earthGltf.scene;
    normalizeModel(earth, 2.4);
    earth.position.set(-2.6, -0.2, 0);
    scene.add(earth);

    setProgress(45, "Preparando a Lua...");
    const moonGltf = await loader.loadAsync(new URL("../Moon.gltf", import.meta.url).href, (event) => {
      if (event.total) setProgress(45 + (event.loaded / event.total) * 25, "Carregando a Lua...");
    });

    moon = moonGltf.scene;
    normalizeModel(moon, 0.85);
    moon.position.set(2.8, 1.2, 0);
    scene.add(moon);

    setProgress(72, "Preparando o foguete...");
    const rocketGltf = await loader.loadAsync(new URL("../Rocket.gltf", import.meta.url).href, (event) => {
      if (event.total) setProgress(72 + (event.loaded / event.total) * 20, "Carregando o foguete...");
    });
    rocket = rocketGltf.scene;
    normalizeModel(rocket, 0.7);
    rocket.position.set(-1.7, -0.45, 0.5);
    rocket.rotation.z = -Math.PI / 2;
    scene.add(rocket);

    setProgress(92, "Iniciando a viagem...");
  } catch (error) {
    console.error("Não foi possível carregar os modelos 3D.", error);
    journeyStatus.classList.add("is-error");
    finished = true;
    setProgress(100, "Falha ao carregar os modelos 3D.");
  }
}

function animate(now) {
  if (earth) earth.rotation.y += reducedMotion ? 0 : 0.0015;
  if (moon) moon.rotation.y += reducedMotion ? 0 : 0.001;
  if (rocket) {
    const elapsed = now - startedAt;
    const routeProgress = Math.min(elapsed / minimumLoadTime, 1);
    const easedProgress = routeProgress * routeProgress * (3 - 2 * routeProgress);
    rocket.position.x = -1.7 + 4.5 * easedProgress;
    rocket.position.y = -0.45 + 1.35 * easedProgress;
  }
  renderer.render(scene, camera);

  const elapsed = now - startedAt;
  if (!finished && elapsed >= minimumLoadTime) {
    if (progress >= 92) {
      setProgress(100, "Viagem preparada.");
      finished = true;
      window.setTimeout(() => {
        window.location.assign("./os/index.html");
      }, reducedMotion ? 80 : 650);
    } else if (!journeyStatus.classList.contains("is-error")) {
      setProgress(Math.min(92, 92 * (elapsed / minimumLoadTime)), "Preparando a viagem...");
    }
  }

  requestAnimationFrame(animate);
}

window.addEventListener("resize", resize);
resize();
loadModels();
requestAnimationFrame(animate);
