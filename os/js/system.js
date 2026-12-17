import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const os = document.querySelector("#os");
const launchButton = document.querySelector("#launch-button");
const bootStatus = document.querySelector("#boot-status");
const earthCanvas = document.querySelector("#earth-preview");
const bootCanvas = document.querySelector("#boot-scene");
const flightPath = document.querySelector(".flight-path");
const bootProgressBar = document.querySelector(".boot-screen .progress-bar");
const projectZoom = document.querySelector("#project-zoom");
const projectZoomValue = document.querySelector("#project-zoom-value");
const projectZoomHint = document.querySelector("#project-zoom-hint");
const projectGallery = document.querySelector("#project-gallery");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const bootDuration = reducedMotion ? 100 : 2600;

let state = "off";
let projectsRevealed = false;
let earth;
let bootRenderer;
let bootMoon;
let bootRocket;
let bootRoute;
let bootMoonRadius = 0;
let bootRocketNoseLength = 0;
let bootStartedAt = 0;

const earthScene = new THREE.Scene();
const earthCamera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
earthCamera.position.z = 4.3;
earthScene.add(new THREE.AmbientLight(0x9ba9d9, 1.3));

const sunlight = new THREE.DirectionalLight(0xffffff, 3.5);
sunlight.position.set(-5, 8, 10);
earthScene.add(sunlight);
let earthRenderer;

const bootScene = new THREE.Scene();
const bootCamera = new THREE.OrthographicCamera(-4, 4, 1.3, -1.3, 0.1, 30);
bootCamera.position.z = 10;
bootScene.add(new THREE.AmbientLight(0x9ba9d9, 1.5));

const bootSunlight = new THREE.DirectionalLight(0xffffff, 3.2);
bootSunlight.position.set(-4, 6, 8);
bootScene.add(bootSunlight);

function resizeEarth() {
  if (!earthRenderer) {
    return;
  }

  const { width, height } = earthCanvas.getBoundingClientRect();
  earthCamera.aspect = width / height;
  earthCamera.updateProjectionMatrix();
  earthRenderer.setSize(width, height, false);
}

function resizeBootScene() {
  if (!bootRenderer) {
    return;
  }

  const { width, height } = flightPath.getBoundingClientRect();
  if (width === 0 || height === 0) {
    return;
  }

  const aspect = width / height;
  const halfHeight = 1.3;
  bootCamera.left = -halfHeight * aspect;
  bootCamera.right = halfHeight * aspect;
  bootCamera.top = halfHeight;
  bootCamera.bottom = -halfHeight;
  bootCamera.updateProjectionMatrix();
  bootRenderer.setSize(width, height, false);

  if (bootMoon && bootRocket) {
    const halfWidth = halfHeight * aspect;
    bootMoon.position.set(halfWidth * 0.4, 0.1, 0);

    const start = new THREE.Vector3(-halfWidth * 0.4, -0.12, 0);
    const approach = new THREE.Vector3(0.72, 0.69, 0).normalize();
    const contactNormal = approach.clone().negate();
    const contact = bootMoon.position.clone().addScaledVector(
      contactNormal,
      bootMoonRadius,
    );
    const end = contact.clone().addScaledVector(approach, -bootRocketNoseLength);
    bootRoute = new THREE.CubicBezierCurve3(
      start,
      new THREE.Vector3(-halfWidth * 0.18, 0.7, 0),
      end.clone().addScaledVector(approach, -0.8),
      end,
    );
    if (state !== "booting") {
      bootRocket.position.copy(start);
    }
  }
}

function normalizeModel(model, targetSize) {
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const longestSide = Math.max(size.x, size.y, size.z);
  if (longestSide === 0) {
    throw new Error("Um dos modelos da inicialização não tem dimensões válidas.");
  }

  const scale = targetSize / longestSide;
  model.position.sub(center).multiplyScalar(scale);
  model.scale.multiplyScalar(scale);
}

async function loadBootModels() {
  try {
    bootRenderer = new THREE.WebGLRenderer({
      canvas: bootCanvas,
      alpha: true,
      antialias: true,
    });
    bootRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    bootRenderer.outputColorSpace = THREE.SRGBColorSpace;
    bootRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    bootRenderer.toneMappingExposure = 1.2;

    const loader = new GLTFLoader();
    const [moonGltf, rocketGltf] = await Promise.all([
      loader.loadAsync(new URL("../../Moon.gltf", import.meta.url).href),
      loader.loadAsync(new URL("../../Rocket.gltf", import.meta.url).href),
    ]);
    bootMoon = moonGltf.scene;
    bootRocket = rocketGltf.scene;
    normalizeModel(bootMoon, 0.9);
    normalizeModel(bootRocket, 0.75);

    const moonBounds = new THREE.Box3().setFromObject(bootMoon);
    const moonSize = moonBounds.getSize(new THREE.Vector3());
    bootMoonRadius = Math.max(moonSize.x, moonSize.y) / 2;

    const rocketBounds = new THREE.Box3().setFromObject(bootRocket);
    const rocketSize = rocketBounds.getSize(new THREE.Vector3());
    bootRocket.userData.hasVerticalNose = rocketSize.y > rocketSize.x;
    bootRocketNoseLength = (
      bootRocket.userData.hasVerticalNose ? rocketSize.y : rocketSize.x
    ) / 2;
    if (bootRocket.userData.hasVerticalNose) {
      bootRocket.rotation.z = -Math.PI / 2;
    }

    bootScene.add(bootMoon, bootRocket);
    resizeBootScene();
    window.requestAnimationFrame(animateBootScene);
  } catch (error) {
    console.error("Não foi possível carregar os modelos 3D de inicialização.", error);
  }
}

function animateBootScene(now) {
  if (bootMoon && bootRocket && bootRoute) {
    bootMoon.rotation.y += 0.001;

    if (state === "booting") {
      const progress = Math.min((now - bootStartedAt) / bootDuration, 1);
      const easedProgress = progress * progress * (3 - 2 * progress);
      bootRocket.position.copy(bootRoute.getPoint(easedProgress));

      const tangent = bootRoute.getTangent(easedProgress);
      bootRocket.rotation.z = Math.atan2(tangent.y, tangent.x) -
        (bootRocket.userData.hasVerticalNose ? Math.PI / 2 : 0);
      bootProgressBar.style.width = `${Math.round(progress * 100)}%`;

      const rocketTip = bootRocket.position.clone().addScaledVector(
        tangent,
        bootRocketNoseLength,
      );
      if (
        Math.hypot(
          rocketTip.x - bootMoon.position.x,
          rocketTip.y - bootMoon.position.y,
        ) <= bootMoonRadius + 0.015
      ) {
        bootProgressBar.style.width = "100%";
        bootStatus.textContent = "Lua alcançada. Sistema pronto.";
        setState("home");
      }
    }

    bootRenderer.render(bootScene, bootCamera);
  }

  window.requestAnimationFrame(animateBootScene);
}

function animateEarth() {
  if (earth) {
    earth.rotation.y += 0.0018;
    earthRenderer.render(earthScene, earthCamera);
  }
  window.requestAnimationFrame(animateEarth);
}

async function loadEarth() {
  try {
    earthRenderer = new THREE.WebGLRenderer({
      canvas: earthCanvas,
      alpha: true,
      antialias: true,
    });
    earthRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    earthRenderer.outputColorSpace = THREE.SRGBColorSpace;
    earthRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    earthRenderer.toneMappingExposure = 1.2;

    const gltf = await new GLTFLoader().loadAsync(
      new URL("../../Earth.gltf", import.meta.url).href,
    );
    const hemisphere = gltf.scene;

    const bounds = new THREE.Box3().setFromObject(hemisphere);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const longestSide = Math.max(size.x, size.y, size.z);
    if (longestSide === 0) {
      throw new Error("O modelo da Terra não tem dimensões válidas.");
    }

    const modelScale = 2.2 / longestSide;
    hemisphere.scale.setScalar(modelScale);
    hemisphere.position.copy(center).multiplyScalar(-modelScale);

    const oppositeHemisphere = hemisphere.clone();
    oppositeHemisphere.scale.y *= -1;
    oppositeHemisphere.position.y *= -1;

    earth = new THREE.Group();
    earth.add(hemisphere, oppositeHemisphere);
    earthScene.add(earth);
    resizeEarth();
    animateEarth();
  } catch (error) {
    console.error("Não foi possível carregar o modelo 3D da Terra.", error);
  }
}

function setState(nextState) {
  state = nextState;
  os.dataset.state = nextState;

  const isBooting = nextState === "booting";
  launchButton.disabled = isBooting;
  launchButton.setAttribute("aria-hidden", String(nextState !== "off"));
  document.querySelector(".power-screen").setAttribute("aria-hidden", String(nextState !== "off"));
  document.querySelector(".boot-screen").setAttribute("aria-hidden", String(nextState !== "booting"));
  document.querySelector(".home-screen").setAttribute("aria-hidden", String(nextState !== "home"));

  if (isBooting) {
    window.requestAnimationFrame(resizeBootScene);
  }
}

function updateProjectZoom() {
  const zoom = Number(projectZoom.value);
  const zoomLabel = `${zoom.toFixed(1)}x`;
  const shouldRevealProjects = zoom >= 2.5;

  projectZoomValue.value = zoomLabel;
  projectZoomValue.textContent = zoomLabel;
  projectZoom.setAttribute("aria-valuetext", zoomLabel);
  projectGallery.hidden = !shouldRevealProjects;

  if (projectsRevealed !== shouldRevealProjects) {
    projectsRevealed = shouldRevealProjects;
    projectZoomHint.textContent = shouldRevealProjects
      ? "Projetos revelados. Deslize a lista para explorar."
      : "Arraste o controle até 2.5x para ver os jogos.";
  }
}

function launchSystem() {
  if (state !== "off") {
    return;
  }

  setState("booting");
  bootStartedAt = performance.now();
  bootStatus.textContent = "Foguete em rota para a Lua...";
}

launchButton.addEventListener("click", launchSystem);
projectZoom.addEventListener("input", updateProjectZoom);
window.addEventListener("resize", resizeEarth);
window.addEventListener("resize", resizeBootScene);
updateProjectZoom();
loadEarth();
loadBootModels();

window.addEventListener("pagehide", () => {
  bootRenderer?.dispose();
  earthRenderer?.dispose();
});
