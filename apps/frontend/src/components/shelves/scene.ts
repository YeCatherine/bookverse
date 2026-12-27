import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BOOK,
  CASE_SIZE,
  ROW,
  caseSize,
  columnsFor,
  slotFor,
  thicknessFor,
} from '@/lib/shelf-layout';

export type ShelfBook = {
  id: number;
  title: string;
  author: string | null;
  pageCount: number;
  cover: string;
};

export type ShelfScene = {
  /** Moves a book a little out of the shelf, or none. */
  highlight(id: number | null): void;
  /** Brings a book to the front, or puts it back. */
  select(id: number | null): void;
  dispose(): void;
};

type Options = {
  books: ShelfBook[];
  reducedMotion: boolean;
  onSelect(id: number | null): void;
  onLost(): void;
};

type Placed = {
  book: ShelfBook;
  group: THREE.Group;
  thickness: number;
  home: THREE.Vector3;
};

const BOARD = 0.028;
const DEPTH = 0.95;

/** Walnut drawn in code, so no image file is needed. The seed is fixed. */
function woodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4a2a1b';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const y = random() * 512;
    const bend = random() * 10 - 5;
    ctx.strokeStyle =
      random() > 0.5
        ? `rgba(24, 11, 6, ${0.08 + random() * 0.2})`
        : `rgba(150, 92, 58, ${0.04 + random() * 0.12})`;
    ctx.lineWidth = 0.5 + random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + bend, 340, y - bend, 512, y);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** The cover as a texture, and its background colour for the binding. */
async function loadCover(url: string) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, 512, 768);
  const [r, g, b, a] = Array.from(ctx.getImageData(6, 6, 1, 1).data);
  if (a === 0) return null; // an empty image: keep the plain binding
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return {
    texture,
    binding: new THREE.Color().setRGB(
      r / 255,
      g / 255,
      b / 255,
      THREE.SRGBColorSpace,
    ),
  };
}

/** Without a graphics card one picture can hold the processor for seconds. */
function drawsInSoftware(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): boolean {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(
    String(name),
  );
}

/**
 * A bookcase with the given books, cover out. It draws only while something
 * moves. Throws when the browser has no WebGL, or only a slow software one; the
 * page then shows covers.
 */
export function createShelfScene(
  host: HTMLElement,
  { books, reducedMotion, onSelect, onLost }: Options,
): ShelfScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  if (drawsInSoftware(renderer.getContext())) {
    renderer.dispose();
    throw new Error('3D here is drawn by the processor');
  }
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.display = 'block';
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.28;

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  const key = new THREE.SpotLight('#ffe2b8', 260, 0, 0.9, 0.9, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  scene.add(key, key.target);

  const wood = woodTexture();
  const walnut = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 });
  const back = new THREE.MeshStandardMaterial({
    map: wood,
    color: '#8d7468',
    roughness: 0.8,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: '#d9b066',
    metalness: 1,
    roughness: 0.28,
  });
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffe3ae' });
  const paper = new THREE.MeshStandardMaterial({
    color: '#efe4cc',
    roughness: 0.95,
  });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const part = (
    parent: THREE.Object3D,
    material: THREE.Material | THREE.Material[],
    size: [number, number, number],
    at: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(box, material);
    mesh.scale.set(...size);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  let disposed = false;
  const owned: { dispose(): void }[] = [];
  const placed: Placed[] = books.slice(0, CASE_SIZE).map((book) => {
    const group = new THREE.Group();
    const thickness = thicknessFor(book.pageCount);
    const cloth = new THREE.MeshStandardMaterial({
      color: '#5a1a2a',
      roughness: 0.6,
    });
    const front = new THREE.MeshStandardMaterial({
      color: '#5a1a2a',
      roughness: 0.9,
      envMapIntensity: 0.4,
    });
    owned.push(cloth, front);
    const { width: w, height: h } = BOOK;
    const edge = thickness / 2 - BOARD / 2;
    // +x, -x, +y, -y, +z (the cover), -z
    const faces = [cloth, cloth, cloth, cloth, front, cloth];
    part(group, faces, [w, h, BOARD], [0, 0, edge]);
    part(group, cloth, [w, h, BOARD], [0, 0, -edge]);
    // The spine sits between the boards: sharing their plane would flicker.
    part(
      group,
      cloth,
      [BOARD, h, thickness - BOARD * 2],
      [-w / 2 + BOARD / 2, 0, 0],
    );
    part(
      group,
      paper,
      [w - 0.05, h - 0.06, thickness - BOARD * 2],
      [-0.01, 0, 0],
    );
    group.userData.id = book.id;
    scene.add(group);
    loadCover(book.cover)
      .then((cover) => {
        if (!cover) return;
        if (disposed) return cover.texture.dispose();
        owned.push(cover.texture);
        cloth.color.copy(cover.binding);
        front.color.set('#ffffff');
        front.map = cover.texture;
        front.needsUpdate = true;
        wake();
      })
      .catch(() => undefined); // no cover: the cloth binding stays
    return { book, group, thickness, home: new THREE.Vector3() };
  });

  let bookcase = new THREE.Group();
  let columns = 0;
  let distance = 10;

  function buildCase(count: number) {
    scene.remove(bookcase);
    bookcase = new THREE.Group();
    const { width, height } = caseSize(count);
    const rows = CASE_SIZE / count;
    part(bookcase, back, [width, height, 0.06], [0, 0, -DEPTH / 2]);
    for (const side of [-1, 1])
      part(
        bookcase,
        walnut,
        [0.14, height + 0.14, DEPTH],
        [side * (width / 2 + 0.07), 0, 0],
      );
    for (let row = 0; row <= rows; row++) {
      const y = (rows / 2 - row) * ROW;
      part(bookcase, walnut, [width, 0.12, DEPTH], [0, y, 0]);
      part(bookcase, brass, [width, 0.018, 0.012], [0, y, DEPTH / 2 + 0.004]);
      if (row === rows) continue;
      // A lamp strip under each board lights the books below it.
      const strip = part(
        bookcase,
        lamp,
        [width - 0.5, 0.02, 0.05],
        [0, y - 0.075, DEPTH / 2 - 0.12],
      );
      strip.castShadow = false;
      // Four lamps in all, however many shelves: each one costs every pixel.
      const lamps = 4 / rows;
      for (let i = 0; i < lamps; i++) {
        const light = new THREE.PointLight('#ffc77d', 0.9, 3.4, 1.6);
        light.position.set(
          ((i + 0.5) / lamps - 0.5) * width,
          y - 0.2,
          DEPTH / 2 + 0.25,
        );
        bookcase.add(light);
      }
    }
    scene.add(bookcase);
    placed.forEach((item, index) => {
      const slot = slotFor(index, count);
      const floor = slot.y - ROW / 2 + 0.06;
      item.home.set(slot.x, floor + BOOK.height / 2 + 0.01, -0.08);
      item.group.position.copy(item.home);
    });
  }

  let highlighted: number | null = null;
  let selected: number | null = null;
  const pointer = new THREE.Vector2(0, 0);
  const look = new THREE.Vector2(0, 0);
  const goal = new THREE.Vector3();
  let frame = 0;
  let last = 0;

  /** One step towards where everything should be; true while it moves. */
  function step(seconds: number): boolean {
    const ease = reducedMotion ? 1 : 1 - Math.exp(-seconds * 7);
    let moving = false;
    const towards = (from: number, to: number) => {
      const next = from + (to - from) * ease;
      if (Math.abs(to - next) < 0.0008) return to;
      moving = true;
      return next;
    };
    look.set(towards(look.x, pointer.x), towards(look.y, pointer.y));
    camera.position.set(look.x * 0.7, look.y * 0.4, distance);
    camera.lookAt(0, 0, 0);
    for (const { book, group, home, thickness } of placed) {
      const isSelected = book.id === selected;
      const isUp = !isSelected && book.id === highlighted;
      goal.copy(home);
      let turn = 0.1;
      let lean = -0.05;
      if (isSelected) {
        goal.set(home.x * 0.3, home.y * 0.3 + 0.25, distance * 0.42);
        turn = 0.5;
        lean = 0;
      } else if (isUp) {
        goal.z = 0.5 + thickness / 2;
        goal.y += 0.05;
        turn = 0.3;
        lean = 0;
      }
      group.position.set(
        towards(group.position.x, goal.x),
        towards(group.position.y, goal.y),
        towards(group.position.z, goal.z),
      );
      group.rotation.y = towards(group.rotation.y, turn);
      group.rotation.x = towards(group.rotation.x, lean);
    }
    return moving;
  }

  function draw(now: number) {
    frame = 0;
    const seconds = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    const moving = step(seconds);
    renderer.render(scene, camera);
    if (moving) frame = requestAnimationFrame(draw);
    else last = 0;
  }
  function wake() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    const count = columnsFor(width);
    if (count !== columns) {
      columns = count;
      buildCase(count);
    }
    // Phones have the densest screens and the weakest graphics.
    const density = width < 640 ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, density));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    const size = caseSize(count);
    const half = Math.tan((camera.fov * Math.PI) / 360);
    distance =
      Math.max(
        (size.height + 0.3) / 2 / half,
        (size.width + 0.4) / 2 / half / camera.aspect,
      ) +
      DEPTH / 2;
    camera.updateProjectionMatrix();
    key.position.set(-size.width * 0.12, size.height * 0.9, distance * 0.8);
    key.intensity = 4.6 * key.position.lengthSq();
    wake();
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function bookAt(event: PointerEvent | MouseEvent): number | null {
    const area = canvas.getBoundingClientRect();
    ndc.set(
      ((event.clientX - area.left) / area.width) * 2 - 1,
      1 - ((event.clientY - area.top) / area.height) * 2,
    );
    ray.setFromCamera(ndc, camera);
    const [hit] = ray.intersectObjects(placed.map((item) => item.group));
    return (hit?.object.parent?.userData.id as number | undefined) ?? null;
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const id = bookAt(event);
    canvas.style.cursor = id === null ? '' : 'pointer';
    highlighted = id;
    if (!reducedMotion) pointer.copy(ndc);
    wake();
  };
  const onLeave = () => {
    highlighted = null;
    pointer.set(0, 0);
    wake();
  };
  const onClick = (event: MouseEvent) => {
    const id = bookAt(event);
    onSelect(id === selected ? null : id);
  };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    onLost();
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('webglcontextlost', onContextLost);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  return {
    highlight(id) {
      highlighted = id;
      wake();
    },
    select(id) {
      selected = id;
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      for (const item of owned) item.dispose();
      for (const item of [box, wood, walnut, back, brass, lamp, paper])
        item.dispose();
      room.dispose();
      environment.dispose();
      pmrem.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
