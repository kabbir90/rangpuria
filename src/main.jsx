import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import './style.css';

function World({ quality, cameraMode, running, joystickRef, sprinting }) {
  const mountRef = useRef(null);
  const modeRef = useRef(cameraMode);
  const runRef = useRef(running);
  const sprintRef = useRef(sprinting);
  useEffect(() => { modeRef.current = cameraMode; }, [cameraMode]);
  useEffect(() => { runRef.current = running; }, [running]);
  useEffect(() => { sprintRef.current = sprinting; }, [sprinting]);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9ac9c1');
    scene.fog = new THREE.Fog('#9ac9c1', 34, 145);
    const camera = new THREE.PerspectiveCamera(62, host.clientWidth / host.clientHeight, 0.1, 300);
    camera.position.set(0, 5, 10);
    const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1.15));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = quality !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xe3fff6, 0x596b62, 2.0);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe6bf, 3.1);
    sun.position.set(-18, 28, 12);
    sun.castShadow = quality !== 'low';
    sun.shadow.mapSize.set(quality === 'high' ? 1536 : 1024, quality === 'high' ? 1536 : 1024);
    scene.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: '#778c78', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const roadMat = new THREE.MeshStandardMaterial({ color: '#353d3c', roughness: 0.96 });
    const road = new THREE.Mesh(new THREE.BoxGeometry(13, 0.12, 180), roadMat);
    road.position.set(0, 0.07, 0);
    road.receiveShadow = true;
    scene.add(road);
    const sideRoad = new THREE.Mesh(new THREE.BoxGeometry(180, 0.12, 10), roadMat);
    sideRoad.position.set(0, 0.08, -16);
    scene.add(sideRoad);
    const lineMat = new THREE.MeshBasicMaterial({ color: '#e9e1bd' });
    for (let z = -82; z <= 82; z += 9) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 4), lineMat);
      dash.position.set(0, 0.15, z);
      scene.add(dash);
    }

    const buildingMats = ['#d7c8ad','#b8c8bf','#d4d0c1','#b7b4a8','#c8bda9'].map(c => new THREE.MeshStandardMaterial({ color:c, roughness:0.9 }));
    const blocks = [
      [-15,-15,8,10,11],[-22,4,7,9,8],[-15,23,9,11,13],
      [15,-28,8,12,15],[23,-7,10,9,10],[16,17,8,11,12],
      [28,30,12,10,9],[-29,38,9,12,11],[34,-43,10,13,14]
    ];
    blocks.forEach(([x,z,w,d,h],i) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), buildingMats[i % buildingMats.length]);
      b.position.set(x,h/2,z); b.castShadow = true; b.receiveShadow = true; scene.add(b);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w+0.2,0.35,d+0.2), new THREE.MeshStandardMaterial({color:'#777a70'}));
      roof.position.set(x,h+0.15,z); scene.add(roof);
      for (let y=2.2; y<h-1; y+=2.8) for (let xx=-w/2+1.4; xx<w/2-0.5; xx+=2.8) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.9,1.1,0.08), new THREE.MeshStandardMaterial({color:'#54777a',metalness:0.2,roughness:0.35}));
        win.position.set(x+xx,y,z+d/2+0.05); scene.add(win);
      }
    });

    const player = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.95, 4, 8), new THREE.MeshStandardMaterial({color:'#176f68',roughness:0.8}));
    body.position.y = 1.15; body.castShadow = true; player.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({color:'#bd8b69'}));
    head.position.y = 1.95; head.castShadow = true; player.add(head);
    player.position.set(0,0,7); scene.add(player);

    const keys = new Set();
    const validKeys = ['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d','shift'];
    const down = e => {
      const key = e.key.toLowerCase();
      if (validKeys.includes(key)) { keys.add(key); if (key.startsWith('arrow')) e.preventDefault(); }
    };
    const up = e => keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', () => keys.clear());

    const desiredCamera = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const clock = new THREE.Clock();
    let raf = 0;
    const resize = () => {
      const w=host.clientWidth, h=host.clientHeight;
      if (!w || !h) return;
      camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      let x = 0, z = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) z -= 1;
      if (keys.has('s') || keys.has('arrowdown')) z += 1;
      const touch = joystickRef.current || { x: 0, y: 0 };
      x += touch.x || 0;
      z += touch.y || 0;
      const length = Math.hypot(x,z);
      if (length > 1) { x /= length; z /= length; }
      const moving = runRef.current && length > 0.08;
      if (moving) {
        const speed = (sprintRef.current || keys.has('shift')) ? 9.2 : 5.2;
        player.position.x += x * speed * dt;
        player.position.z += z * speed * dt;
        player.position.x = THREE.MathUtils.clamp(player.position.x,-5.2,5.2);
        player.position.z = THREE.MathUtils.clamp(player.position.z,-86,86);
        player.rotation.y = Math.atan2(-x, -z);
      }

      if (modeRef.current === 'first') {
        desiredCamera.set(
          player.position.x + Math.sin(player.rotation.y) * 0.08,
          player.position.y + 1.72,
          player.position.z + Math.cos(player.rotation.y) * 0.08
        );
        camera.position.lerp(desiredCamera, 0.22);
        lookTarget.set(
          player.position.x - Math.sin(player.rotation.y) * 8,
          player.position.y + 1.68,
          player.position.z - Math.cos(player.rotation.y) * 8
        );
        camera.lookAt(lookTarget);
      } else {
        desiredCamera.set(
          player.position.x + Math.sin(player.rotation.y) * 8,
          player.position.y + 5.2,
          player.position.z + Math.cos(player.rotation.y) * 8
        );
        camera.position.lerp(desiredCamera, 1 - Math.pow(0.001, dt));
        lookTarget.set(player.position.x, 1.2, player.position.z);
        camera.lookAt(lookTarget);
      }
      renderer.render(scene,camera);
    };
    animate();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('keydown',down);
      window.removeEventListener('keyup',up);
      renderer.dispose();
      scene.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => m.dispose());
      });
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [quality, joystickRef]);
  return <div className="world" ref={mountRef} aria-label="RANGPURIA 3D prototype scene" />;
}

function App() {
  const [quality,setQuality] = useState('medium');
  const [cameraMode,setCameraMode] = useState('third');
  const [running,setRunning] = useState(true);
  const [sprinting,setSprinting] = useState(false);
  const [showGuide,setShowGuide] = useState(true);
  const joystickRef = useRef({x:0,y:0});
  const padRef = useRef(null);
  const pointerRef = useRef(null);

  const updateJoystick = (event) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const radius = rect.width * 0.34;
    const dx = event.clientX - (rect.left + rect.width/2);
    const dy = event.clientY - (rect.top + rect.height/2);
    const distance = Math.hypot(dx,dy);
    const scale = distance > radius ? radius/distance : 1;
    joystickRef.current = { x: (dx*scale)/radius, y: (dy*scale)/radius };
    const knob = padRef.current.querySelector('.joystick-knob');
    if (knob) knob.style.transform = `translate(${joystickRef.current.x*27}px,${joystickRef.current.y*27}px)`;
  };
  const stopJoystick = () => {
    pointerRef.current = null;
    joystickRef.current = {x:0,y:0};
    const knob = padRef.current?.querySelector('.joystick-knob');
    if (knob) knob.style.transform = 'translate(0,0)';
  };
  const startJoystick = (event) => {
    event.preventDefault();
    pointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateJoystick(event);
  };
  const moveJoystick = (event) => {
    if (pointerRef.current === event.pointerId) updateJoystick(event);
  };

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="#" aria-label="RANGPURIA home"><span className="brand-mark">R</span><span>RANGPURIA<small>RANGPUR CITY • OPEN WORLD</small></span></a>
      <div className="status"><i /> PROTOTYPE BUILD <span>v0.2</span></div>
    </header>
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow">A CITY THAT FEELS LIKE HOME</p>
        <h1>Explore <em>Rangpur.</em><br/>Your world, your way.</h1>
        <p className="intro">Walk the streets, discover familiar places and experience the spirit of northern Bangladesh.</p>
        <div className="hero-actions">
          <button className="primary" onClick={()=>setRunning(v=>!v)}>{running?'Pause world':'Resume world'} <span>↗</span></button>
          <button className="secondary" onClick={()=>setShowGuide(v=>!v)}>{showGuide?'Hide controls':'Show controls'}</button>
        </div>
      </div>
      <div className="scene-frame">
        <div className="scene-label"><span className="live-dot"/> LIVE WORLD PREVIEW</div>
        <World quality={quality} cameraMode={cameraMode} running={running} joystickRef={joystickRef} sprinting={sprinting}/>
        <div className="scene-coords">RANGPUR, BANGLADESH <span>26.15° N · 89.18° E</span></div>
        <div className="mobile-controls" aria-label="Touch movement controls">
          <div className="joystick-pad" ref={padRef} onPointerDown={startJoystick} onPointerMove={moveJoystick} onPointerUp={stopJoystick} onPointerCancel={stopJoystick}>
            <span className="joystick-knob"/>
          </div>
          <button className={sprinting?'sprint-button active':''} onPointerDown={e=>e.preventDefault()} onClick={()=>setSprinting(v=>!v)}>{sprinting?'RUN ON':'RUN'}</button>
        </div>
      </div>
    </section>
    <section className="toolbar">
      <div className="control-group"><label>CAMERA</label><div className="segmented"><button className={cameraMode==='third'?'active':''} onClick={()=>setCameraMode('third')}>Third person</button><button className={cameraMode==='first'?'active':''} onClick={()=>setCameraMode('first')}>First person</button></div></div>
      <div className="control-group"><label>GRAPHICS</label><select value={quality} onChange={e=>setQuality(e.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
      <div className="keyboard-hint">MOVE <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <span>or arrow keys</span></div>
    </section>
    {showGuide && <section className="guide"><div><b>Keyboard controls</b><span>Use W A S D or arrow keys to move. Hold Shift to run faster.</span></div><div><b>Touch controls</b><span>On a phone, drag the virtual joystick to move and tap RUN to toggle faster movement.</span></div><div><b>Prototype map</b><span>This is still a temporary test blockout—not an accurate Rangpur city map. Verified roads, landmarks, vehicles and NPCs are planned next.</span></div></section>}
    <footer><span>RANGPURIA © {new Date().getFullYear()}</span><span>BUILT FOR RANGPUR • BANGLADESH</span></footer>
  </main>;
}

createRoot(document.getElementById('root')).render(<App/>);
