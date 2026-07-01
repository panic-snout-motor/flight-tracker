import { useEffect, useRef } from "react";
import * as THREE from "three";
import "./OutTheWindow.css";

// A procedural ground texture (grassy/earth tones with a faint grid) so the
// terrain has visible motion/detail without loading any external asset.
function makeGroundTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#3a5a34";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const s = 2 + Math.random() * 8;
    const shade = 40 + Math.random() * 45;
    g.fillStyle = `rgba(${shade + 20}, ${shade + 55}, ${shade + 10}, 0.5)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, s, s);
  }
  g.strokeStyle = "rgba(20,40,18,0.5)";
  g.lineWidth = 1;
  for (let i = 0; i <= 256; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

// Scattered warm city lights (clustered into "towns") on a transparent layer,
// shown at night via additive blending so they glow against the dark ground.
function makeCityLightsTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 512);
  const dot = (x, y, r, hue) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, hue);
    grad.addColorStop(1, "rgba(255,200,90,0)");
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  // A dozen clusters (towns), each a blob of little lights.
  for (let t = 0; t < 14; t++) {
    const cx = Math.random() * 512, cy = Math.random() * 512;
    const n = 12 + Math.random() * 40;
    for (let i = 0; i < n; i++) {
      const x = cx + (Math.random() - 0.5) * 70;
      const y = cy + (Math.random() - 0.5) * 70;
      const warm = Math.random();
      const hue = warm < 0.75 ? "rgba(255,214,120,0.95)" : "rgba(255,150,60,0.95)";
      dot(x, y, 1.5 + Math.random() * 2.5, hue);
    }
  }
  // A few lone lights scattered between towns.
  for (let i = 0; i < 120; i++) {
    dot(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 1.5, "rgba(255,210,110,0.8)");
  }
  return new THREE.CanvasTexture(c);
}

// Soft white cloud puffs on a transparent layer.
function makeCloudTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 70;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

// Very rough sun direction from local time-of-day. North = -Z, East = +X.
function sunDirection(date) {
  const h = date.getHours() + date.getMinutes() / 60;
  const dayAngle = ((h - 6) / 12) * Math.PI;   // 0 at 6am, PI at 6pm
  const elev = Math.sin(dayAngle);              // <0 at night
  const az = ((h - 6) / 12) * Math.PI;          // sweeps E→W
  const ce = Math.max(0.02, Math.cos(Math.asin(Math.max(-1, Math.min(1, elev)))));
  return {
    dir: new THREE.Vector3(Math.sin(az) * ce, Math.max(-0.2, elev), -Math.cos(az) * ce).normalize(),
    elev,
  };
}

export default function OutTheWindow({ aircraft, bankDeg = 0 }) {
  const mountRef = useRef(null);
  const stateRef = useRef({ aircraft, bankDeg });
  stateRef.current = { aircraft, bankDeg };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let width = mount.clientWidth || 800;
    let height = mount.clientHeight || 320;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(72, width / height, 1, 400000);
    camera.rotation.order = "YXZ";

    // ── Sky dome (gradient shader) ─────────────────────────
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2a6bd0) },
        bottomColor: { value: new THREE.Color(0xbcd4ea) },
        exponent: { value: 0.7 },
      },
      vertexShader:
        "varying vec3 vWorld; void main(){ vWorld = (modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader:
        "varying vec3 vWorld; uniform vec3 topColor; uniform vec3 bottomColor; uniform float exponent; void main(){ float h=normalize(vWorld).y; float t=pow(max(h,0.0),exponent); gl_FragColor=vec4(mix(bottomColor,topColor,t),1.0);}",
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(200000, 32, 16), skyMat);
    scene.add(sky);

    scene.fog = new THREE.Fog(0xbcd4ea, 8000, 160000);

    // ── Ground ─────────────────────────────────────────────
    const groundTex = makeGroundTexture();
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(600, 600);
    const groundMat = new THREE.MeshBasicMaterial({ map: groundTex });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600000, 600000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // City lights — only visible at night (opacity driven in the animate loop).
    const cityTex = makeCityLightsTexture();
    cityTex.wrapS = cityTex.wrapT = THREE.RepeatWrapping;
    cityTex.repeat.set(150, 150);
    const cityMat = new THREE.MeshBasicMaterial({
      map: cityTex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
    });
    const cityLights = new THREE.Mesh(new THREE.PlaneGeometry(600000, 600000), cityMat);
    cityLights.rotation.x = -Math.PI / 2;
    cityLights.position.y = 1; // just above the ground to avoid z-fighting
    scene.add(cityLights);

    // ── Cloud layer ────────────────────────────────────────
    const cloudTex = makeCloudTexture();
    cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
    cloudTex.repeat.set(60, 60);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: true,
    });
    const clouds = new THREE.Mesh(new THREE.PlaneGeometry(600000, 600000), cloudMat);
    clouds.rotation.x = -Math.PI / 2;
    clouds.position.y = 2200; // ~7000 ft cloud base
    scene.add(clouds);

    // ── Sun ────────────────────────────────────────────────
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(2600, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff2b0, fog: false })
    );
    scene.add(sun);

    const resize = () => {
      width = mount.clientWidth || width;
      height = mount.clientHeight || height;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const { aircraft: ac, bankDeg: bank } = stateRef.current;
      const altM = ac?.baroAltitude != null ? ac.baroAltitude : 300;
      const vel = ac?.velocity || 0;
      const vr = ac?.verticalRate || 0;
      const hdg = ac?.heading || 0;

      const camH = Math.max(20, altM);
      camera.position.set(0, camH, 0);
      const pitch = vel > 10 ? Math.max(-0.26, Math.min(0.26, Math.asin(Math.max(-1, Math.min(1, vr / vel))))) : 0;
      camera.rotation.set(pitch, -THREE.MathUtils.degToRad(hdg), -THREE.MathUtils.degToRad(bank));

      // Keep the ground/clouds centred under the camera so they always fill view.
      ground.position.set(0, 0, 0);
      clouds.position.x = 0; clouds.position.z = 0;

      const { dir, elev } = sunDirection(new Date());
      sun.position.copy(dir).multiplyScalar(150000);
      sun.position.y += camH;

      // day: 1 in full daylight → 0 at night. night: inverse, ramps in after sunset.
      const day = Math.max(0, Math.min(1, elev * 3 + 0.15));
      const night = Math.max(0, Math.min(1, -elev * 4));

      // Sky: bright blue by day → near-black at night.
      skyMat.uniforms.topColor.value.setRGB(0.01 + 0.15 * day, 0.02 + 0.40 * day, 0.06 + 0.74 * day);
      skyMat.uniforms.bottomColor.value.setRGB(0.03 + 0.70 * day, 0.04 + 0.79 * day, 0.09 + 0.83 * day);
      scene.fog.color.copy(skyMat.uniforms.bottomColor.value);

      // Ground/clouds are unlit, so fade their brightness with the sun.
      const gb = 0.12 + 0.88 * day;
      groundMat.color.setScalar(gb);
      cloudMat.color.setScalar(0.15 + 0.85 * day);
      cloudMat.opacity = 0.85 * (0.35 + 0.65 * day);

      // City lights glow at night.
      cityMat.opacity = night;
      sun.visible = elev > -0.02;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      groundTex.dispose(); cloudTex.dispose(); cityTex.dispose();
      groundMat.dispose(); cloudMat.dispose(); cityMat.dispose(); skyMat.dispose();
      ground.geometry.dispose(); clouds.geometry.dispose(); cityLights.geometry.dispose();
      sky.geometry.dispose(); sun.geometry.dispose();
      sun.material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="otw-canvas" role="img" aria-label="Out-the-window view from the flight deck" />;
}
