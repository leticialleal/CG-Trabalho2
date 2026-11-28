import vertShaderSrc from "./illumination.vert.js";
import fragShaderSrc from "./illumination.frag.js";
import floorVertShaderSrc from "./floor.vert.js";
import floorFragShaderSrc from "./floor.frag.js";

import WebGPU from "./lib/webgpu.js";

import { HalfEdgeDS } from "./lib/half-edge.js";

import { loadMesh } from "./load-mesh.js";
import {
  createLookAtMat4,
  createNormalMat4,
  createPerspectiveMat4,
  createRotationYMat4,
  createScaleMat4,
  createTranslationMat4,
  multiplyMat4,
} from "./lib/utils.js";

import { createTableMesh } from "./lib/table-mesh.js";

const FLOOR_Y = 0;
const FLOOR_SIZE = 16;
const FLOOR_REPEAT = 4;

function createBunnyGeometry(coords, indices, color) {
  const heds = new HalfEdgeDS();
  heds.build(coords, indices);
  for (const vertex of heds.vertices) {
    vertex.color = color;
  }
  const [positions, colors, normals, triangles] = heds.getVBOs();
  return { positions, colors, normals, indices: triangles };
}

function createTableGeometry(color) {
  const { positions, normals, indices } = createTableMesh();
  const colors = new Float32Array(positions.length);
  for (let i = 0; i < colors.length; i += 4) {
    colors.set(color, i);
  }
  return { positions, colors, normals, indices };
}

function createFloorGeometry(size, repeat) {
  const half = size / 2;

  const positions = [
    -half,
    0,
    half,
    1,
    half,
    0,
    half,
    1,
    half,
    0,
    -half,
    1,
    -half,
    0,
    -half,
    1,
  ];

  const uvs = [0, repeat, repeat, repeat, repeat, 0, 0, 0];

  const normals = [0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0];

  const indices = [0, 1, 2, 0, 2, 3];

  return { positions, uvs, normals, indices };
}

class Mesh {
  constructor(gpu, program, position, scale, geometry, texture = null) {
    this.position = position;
    this.scale = scale;
    this.program = program;
    this.shape = gpu.createShape({
      buffers: [
        geometry.positions,
        texture ? geometry.uvs : geometry.colors,
        geometry.normals,
      ],
      indices: geometry.indices,
      indexFormat: "uint32",
      vertexCount: geometry.positions.length / 4,
    });

    if (texture) {
      this.uniform = {
        data: new Float32Array(84),
        buffer: gpu.createUniformBuffer(new Float32Array(84)),
      };

      this.sampler = gpu.createSampler({
        addressModeU: "repeat",
        addressModeV: "repeat",
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
      });
      this.bindGroup = gpu.createBindGroup(program, [
        { binding: 0, resource: { buffer: this.uniform.buffer } },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: texture.createView() },
      ]);
    } else {
      this.uniform = gpu.createUniform(program, new Float32Array(84));
      this.bindGroup = this.uniform.bindGroup;
    }
  }

  createModelMatrix() {
    const scale = createScaleMat4(this.scale, this.scale, this.scale);
    const translate = createTranslationMat4(...this.position);
    return multiplyMat4(translate, scale);
  }

  updateUniform(model, view, projection, light) {
    const modelView = multiplyMat4(view, model);
    const normalMatrix = createNormalMat4(modelView);

    this.uniform.data.set(model, 0);
    this.uniform.data.set(view, 16);
    this.uniform.data.set(projection, 32);
    this.uniform.data.set(normalMatrix, 48);
    this.uniform.data.set(light.position, 64);
    this.uniform.data.set(light.ambient, 68);
    this.uniform.data.set(light.diffuse, 72);
    this.uniform.data.set(light.specular, 76);
    this.uniform.data.set(light.params, 80);
  }

  draw(gpu, view, projection, light) {
    const model = this.createModelMatrix();

    this.updateUniform(model, view, projection, light);
    gpu.writeBuffer(this.uniform.buffer, this.uniform.data);
    gpu.draw(this.program, this.shape, [this.bindGroup]);
  }
}

class Scene {
  constructor(gpu, coords, indices, floorTexture) {
    this.light = {
      position: [-2, 3, 4, 1],
      ambient: [1, 1, 1, 0.25],
      diffuse: [1, 1, 1, 0.75],
      specular: [1, 1, 1, 0.2],
      params: [48, 0, 0, 0],
    };

    this.program = gpu.createProgram(vertShaderSrc, fragShaderSrc, {
      cullMode: "back",
      buffers: [
        {
          arrayStride: 4 * 4,
          attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }],
        },
        {
          arrayStride: 4 * 4,
          attributes: [{ shaderLocation: 1, offset: 0, format: "float32x4" }],
        },
        {
          arrayStride: 4 * 4,
          attributes: [{ shaderLocation: 2, offset: 0, format: "float32x4" }],
        },
      ],
    });

    this.floorProgram = gpu.createProgram(
      floorVertShaderSrc,
      floorFragShaderSrc,
      {
        cullMode: "back",
        buffers: [
          {
            arrayStride: 4 * 4,
            attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }],
          },
          {
            arrayStride: 2 * 4,
            attributes: [{ shaderLocation: 1, offset: 0, format: "float32x2" }],
          },
          {
            arrayStride: 4 * 4,
            attributes: [{ shaderLocation: 2, offset: 0, format: "float32x4" }],
          },
        ],
      },
    );

    const TABLE_TOP = 1.6;
    const bunnyScale = 6;

    let bunnyMinY = Infinity;
    for (let i = 1; i < coords.length; i += 4) {
      bunnyMinY = Math.min(bunnyMinY, coords[i]);
    }

    this.meshes = [
      new Mesh(
        gpu,
        this.floorProgram,
        [0, FLOOR_Y, 0],
        1,
        createFloorGeometry(FLOOR_SIZE, FLOOR_REPEAT),
        floorTexture,
      ),
      new Mesh(
        gpu,
        this.program,
        [0, 0, 0],
        1,
        createTableGeometry([0.45, 0.85, 1, 1]),
      ),
      new Mesh(
        gpu,
        this.program,
        [0, TABLE_TOP - bunnyScale * bunnyMinY, 0],
        bunnyScale,
        createBunnyGeometry(coords, indices, [1, 0.81, 0.88, 1]),
      ),
    ];
  }

  createViewMatrix() {
    const eye = [0, 2.8, 6];
    const at = [0, 1, 0];
    const up = [0, 1, 0];

    return createLookAtMat4(eye, at, up, true);
  }

  createProjectionMatrix() {
    const aspect = 1024 / 768;
    return createPerspectiveMat4(Math.PI / 4, aspect, 0.1, 20);
  }

  draw(gpu) {
    const view = this.createViewMatrix();
    const projection = this.createProjectionMatrix();

    for (const mesh of this.meshes) {
      mesh.draw(gpu, view, projection, this.light);
    }
  }
}

class Main {
  async init() {
    this.gpu = await WebGPU.createCanvas("#glcanvas", 1024, 768);
    const { coords, indices } = await loadMesh(
      new URL("./bun_zipper.ply", import.meta.url),
    );
    const floorTexture = await this.gpu.createTextureFromImage(
      new URL("./Tiles074_1K-JPG_Color.jpg", import.meta.url),
    );
    this.scene = new Scene(this.gpu, coords, indices, floorTexture);
  }

  draw() {
    this.gpu.start();
    this.scene.draw(this.gpu);
    this.gpu.finish();
    requestAnimationFrame(this.draw.bind(this));
  }
}

try {
  const app = new Main();
  await app.init();
  app.draw();
} catch (error) {
  console.error(error);
  document.body.insertAdjacentHTML("beforeend", `<p>${error.message}</p>`);
}
