export class Vertex {
  constructor(vid, x, y, z, color = [0.5, 0.2, 0.4, 1.0]) {
    this.vid = vid;

    this.position = [x, y, z, 1];
    this.normal = [0.0, 0.0, 0.0, 0.0];
    this.color = color;

    this.he = null;
  }
}

export class HalfEdge {
  constructor(vertex) {
    this.vertex = vertex;

    this.next = null;
    this.face = null;

    this.opposite = null;
  }
}

export class Face {
  constructor(baseHe) {
    this.baseHe = baseHe;
  }
}

export class HalfEdgeDS {
  constructor() {
    this.vertices = [];
    this.halfEdges = [];
    this.faces = [];
  }

  build(coords, trigs) {
    for (let vid = 0; vid < coords.length; vid+=4) {
      const x = coords[vid];
      const y = coords[vid + 1];
      const z = coords[vid + 2];

      const v = new Vertex(vid / 4, x, y, z);
      this.vertices.push(v);
    }

    for (let tid = 0; tid < trigs.length; tid+=3) {
      const v0  = this.vertices[ trigs[tid + 0] ];
      const v1  = this.vertices[ trigs[tid + 1] ];
      const v2  = this.vertices[ trigs[tid + 2] ];

      const he0 = new HalfEdge(v0);
      const he1 = new HalfEdge(v1);
      const he2 = new HalfEdge(v2);

      const face = new Face(he0);
      this.faces.push(face);

      he0.face = face;
      he1.face = face;
      he2.face = face;

      he0.next = he1;
      he1.next = he2;
      he2.next = he0;

      this.halfEdges.push(he0, he1, he2);
    }

    this.computeOpposites();
    this.computeVertexHe();

    this.computeNormals();

  }

  computeOpposites() {
    const visited = {};

    for (let hid = 0; hid < this.halfEdges.length; hid ++) {
      const a = this.halfEdges[hid].vertex.vid;
      const b = this.halfEdges[hid].next.vertex.vid;

      const k = `k${Math.min(a,b)},${Math.max(a,b)}`;

      if (visited[k] !== undefined) {
        const op = visited[k];
        op.opposite = this.halfEdges[hid];
        this.halfEdges[hid].opposite = op;

        delete visited[k];
      }
      else {
        visited[k] = this.halfEdges[hid];
      }
    }
  }

  computeVertexHe() {
    for (let hid = 0; hid < this.halfEdges.length; hid ++) {
      const v = this.halfEdges[hid].vertex;

      if (v.he === null) {
        v.he = this.halfEdges[hid];
      }
      else if(this.halfEdges[hid].opposite === null) {
        v.he = this.halfEdges[hid];
      }
    }
  }

  computeNormals() {
    for (const v of this.vertices) {
      v.normal = [0, 0, 0, 0];

      for (const face of this.estrela(v)) {
        const p0 = face.baseHe.vertex.position;
        const p1 = face.baseHe.next.vertex.position;
        const p2 = face.baseHe.next.next.vertex.position;

        const a = [p1[0]-p0[0], p1[1]-p0[1], p1[2]-p0[2]];
        const b = [p2[0]-p0[0], p2[1]-p0[1], p2[2]-p0[2]];

        v.normal[0] += a[1]*b[2] - a[2]*b[1];
        v.normal[1] += a[2]*b[0] - a[0]*b[2];
        v.normal[2] += a[0]*b[1] - a[1]*b[0];
      }

      const len = Math.hypot(v.normal[0], v.normal[1], v.normal[2]);
      if (len > 0) {
        v.normal[0] /= len;
        v.normal[1] /= len;
        v.normal[2] /= len;
      }
    }
  }

  getVBOs() {
    const coords  = [];
    const colors  = [];
    const normals = [];
    const indices = [];

    for (let vId = 0; vId < this.vertices.length; vId++) {
      const v = this.vertices[vId];

      coords.push(...v.position);
      colors.push(...v.color);
      normals.push(...v.normal);
    }

    for (let hid = 0; hid < this.halfEdges.length; hid++) {
      indices.push(this.halfEdges[hid].vertex.vid);
    }

    return [coords, colors, normals, indices];
  }

  estrela(v) {
    if (v.he === null) return [];
    const faces = [];
    const start = v.he;
    let he = start;

    do {
      faces.push(he.face);
      const prev = he.next.next;      
      he = prev.opposite;             
    } while (he !== null && he !== start);

    
    if (he === null) {
      he = start.opposite;            
      while (he !== null) {
        faces.push(he.face);
        he = he.next.opposite;        
      }
    }

    return faces;
  }
}