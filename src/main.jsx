import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import './style.css';

function World({ quality, cameraMode, running }) {
  const mountRef = useRef(null);
  const modeRef = useRef(cameraMode);
  const runRef = useRef(running);
  useEffect(() => { modeRef.current = cameraMode; }, [cameraMode]);
  useEffect(() => { runRef.current = running; }, [running]);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9ac9c1');
    scene.fog = new THREE.Fog('#9ac9c1', 34, 145);
    const camera = new THREE.PerspectiveCamera(62, host.clientWidth / host.clientHeight, 0.1, 300);
    camera.position.set(0, 5, 10);
    const renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1.25));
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
    sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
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
    const down = e => { if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)) { keys.add(e.key.toLowerCase()); } };
    const up = e => keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    let frame = 0;
    let raf = 0;
    const resize = () => { const w=host.clientWidth,h=host.clientHeight; camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h); };
    const observer = new ResizeObserver(resize); observer.observe(host);
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const step = runRef.current ? 0.13 : 0;
      if (keys.has('w') || keys.has('arrowup')) player.position.z -= step;
      if (keys.has('s') || keys.has('arrowdown')) player.position.z += step;
      if (keys.has('a') || keys.has('arrowleft')) player.position.x -= step;
      if (keys.has('d') || keys.has('arrowright')) player.position.x += step;
      player.position.x = THREE.MathUtils.clamp(player.position.x,-5.2,5.2);
      if (modeRef.current === 'first') {
        camera.position.set(player.position.x, player.position.y+1.7, player.position.z-0.15);
        camera.lookAt(player.position.x, player.position.y+1.7, player.position.z-8);
      } else {
        const target = new THREE.Vector3(player.position.x,1.3,player.position.z);
        camera.position.lerp(new THREE.Vector3(player.position.x,5.3,player.position.z+9),0.08);
        camera.lookAt(target);
      }
      frame++;
      renderer.render(scene,camera);
    };
    animate();
    return () => {
      cancelAnimationFrame(raf); observer.disconnect();
      window.removeEventListener('keydown',down); window.removeEventListener('keyup',up);
      renderer.dispose(); host.removeChild(renderer.domElement);
    };
  }, [quality]);
  return <div className="world" ref={mountRef} aria-label="RANGPURIA 3D prototype scene" />;
}

function App() {
  const [quality,setQuality] = useState('medium');
  const [cameraMode,setCameraMode] = useState('third');
  const [running,setRunning] = useState(true);
  const [showGuide,setShowGuide] = useState(true);
  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="#" aria-label="RANGPURIA home"><span className="brand-mark">R</span><span>RANGPURIA<small>RANGPUR CITY • OPEN WORLD</small></span></a>
      <div className="status"><i /> PROTOTYPE BUILD <span>v0.1</span></div>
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
        <World quality={quality} cameraMode={cameraMode} running={running}/>
        <div className="scene-coords">RANGPUR, BANGLADESH <span>26.15° N · 89.18° E</span></div>
      </div>
    </section>
    <section className="toolbar">
      <div className="control-group"><label>CAMERA</label><div className="segmented"><button className={cameraMode==='third'?'active':''} onClick={()=>setCameraMode('third')}>Third person</button><button className={cameraMode==='first'?'active':''} onClick={()=>setCameraMode('first')}>First person</button></div></div>
      <div className="control-group"><label>GRAPHICS</label><select value={quality} onChange={e=>setQuality(e.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
      <div className="keyboard-hint">MOVE <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <span>or arrow keys</span></div>
    </section>
    {showGuide && <section className="guide"><div><b>Prototype controls</b><span>Use W A S D or arrow keys to move along the temporary test street.</span></div><div><b>What you are seeing</b><span>A procedural blockout only. Real Rangpur roads, landmarks, characters, vehicles and NPCs are not integrated yet.</span></div></section>}
    <footer><span>RANGPURIA © {new Date().getFullYear()}</span><span>BUILT FOR RANGPUR • BANGLADESH</span></footer>
  </main>;
}

createRoot(document.getElementById('root')).render(<App/>);