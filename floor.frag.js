export default /* wgsl */ `
struct Light {
  position : vec4f,
  ambient : vec4f,
  diffuse : vec4f,
  specular : vec4f,
};

struct Material {
  ambient : vec4f,
  diffuse : vec4f,
  specular : vec4f,
  shininess : vec4f,
};

struct Uniforms {
  model : mat4x4f,
  view : mat4x4f,
  projection : mat4x4f,
  normalMatrix : mat4x4f,
  lights : array<Light, 2>,
  material : Material,
};

@group(0) @binding(0) var<uniform> uniforms : Uniforms;
@group(0) @binding(1) var colorSampler : sampler;
@group(0) @binding(2) var colorMap : texture_2d<f32>;

fn phong(base : vec3f, viewPosition : vec3f, viewNormal : vec3f) -> vec3f {
  let normal = normalize(viewNormal);
  let cameraDir = normalize(-viewPosition);
  let material = uniforms.material;

  var result = vec3f(0.0);
  for (var i = 0; i < 2; i++) {
    let light = uniforms.lights[i];
    let lightPosition = (uniforms.view * light.position).xyz;
    let lightDir = normalize(lightPosition - viewPosition);

    let diffuseFactor = max(0.0, dot(normal, lightDir));
    let reflectDir = reflect(-lightDir, normal);
    let specularFactor = pow(max(0.0, dot(reflectDir, cameraDir)), material.shininess.x);

    result += material.ambient.rgb * light.ambient.rgb * base;
    result += diffuseFactor * material.diffuse.rgb * light.diffuse.rgb * base;
    if (diffuseFactor > 0.0) {
      result += specularFactor * material.specular.rgb * light.specular.rgb;
    }
  }
  return min(result, vec3f(1.0));
}

@fragment
fn main(
  @location(0) uv : vec2f,
  @location(1) viewPosition : vec3f,
  @location(2) viewNormal : vec3f,
) -> @location(0) vec4f {
  let color = textureSample(colorMap, colorSampler, uv);
  return vec4f(phong(color.rgb, viewPosition, viewNormal), 1.0);
}
`;
