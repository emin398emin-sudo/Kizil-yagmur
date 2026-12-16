// Three.js otomatik yedekli CDN yükleyici (jsDelivr -> unpkg).
// Eski importmap uyumsuzluklarını önler ve tek noktadan yerele alınabilir.
function importWithTimeout(url, ms = 10000) {
  return Promise.race([
    import(url),
    new Promise((_, rej) => setTimeout(() => rej(new Error('Zaman asimi: ' + url)), ms)),
  ]);
}

let mod;
try {
  mod = await importWithTimeout('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js', 10000);
} catch {
  try {
    mod = await importWithTimeout('https://unpkg.com/three@0.170.0/build/three.module.min.js', 12000);
  } catch (err) {
    throw new Error('Three.js motoru CDN uzerinden yuklenemedi. Internet baglantini kontrol edip sayfayi yenile. (' + (err?.message || '') + ')');
  }
}

export const {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  ClampToEdgeWrapping,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FogExp2,
  FrontSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  OctahedronGeometry,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RepeatWrapping,
  RGBAFormat,
  RingGeometry,
  Scene,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} = mod;
