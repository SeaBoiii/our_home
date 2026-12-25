// Live light for the builder. Nothing is baked: the flat is kept as a grid of
// 10 cm blocks, and a coarser grid of light meters gathers sky, sun, lamps and
// what bounces off every wall and sofa, a few rays per meter in each frame.
// Sun and lamps also throw real shadows. Brightness is in kilolux.
import * as THREE from 'three';

export const CELL = 0.1;
const N = [140, 28, 100], ORG = [-0.4, -0.1, -0.4]; // the grid of blocks: 14 x 2.8 x 10 m
export const MAX_LAMPS = 32, MAX_SOFT = 40, MAX_WIN = 8;

const GRID = /* glsl */`
#define VN ivec3( ${N.join(', ')} )
#define VO vec3( ${ORG.map((v) => v.toFixed(2)).join(', ')} )
#define VC ${CELL.toFixed(3)}
`;

// Reading the light meters: they are stored in slices, side by side in one picture.
// uA holds brightness and its direction, uB colour and (in a) whether a meter counts.
const METERS = /* glsl */`
uniform vec4 uG; // meters along x, y, z and their spacing
uniform vec4 uAt; // slices per row, 1 / picture size
void slice( sampler2D ta, sampler2D tb, vec3 g, float y, float w, inout vec4 a, inout vec4 b ) {
  vec2 o = vec2( mod( y, uAt.x ), floor( y / uAt.x ) ) * uG.xz;
  vec2 uv = ( o + clamp( g.xz, vec2( 0.5 ), uG.xz - 0.5 ) ) * uAt.yz;
  a += textureLod( ta, uv, 0.0 ) * w; b += textureLod( tb, uv, 0.0 ) * w;
}
void meters( sampler2D ta, sampler2D tb, vec3 p, out vec4 a, out vec4 b ) {
  vec3 g = ( p - VO ) / uG.w;
  float y = clamp( g.y - 0.5, 0.0, uG.y - 1.0 ), y0 = min( floor( y ), uG.y - 2.0 ), f = y - y0;
  a = b = vec4( 0.0 );
  slice( ta, tb, g, y0, 1.0 - f, a, b );
  slice( ta, tb, g, y0 + 1.0, f, a, b );
  float k = 1.0 / max( b.a, 0.02 );
  a *= k; b.rgb *= k;
}
// light falling on a surface that faces n
vec3 falling( vec4 a, vec4 b, vec3 n ) {
  float m0 = max( a.x, 0.0 ), l = length( a.yzw );
  float r = min( l * 1.5 / max( m0, 1e-6 ), 0.96 ), q = clamp( 0.5 + 0.5 * dot( n, a.yzw / max( l, 1e-7 ) ), 0.0, 1.0 );
  float p = 1.0 + 2.0 * r, k = ( 1.0 - r ) / ( 1.0 + r );
  float e = 3.14159 * m0 * ( k + ( 1.0 - k ) * ( p + 1.0 ) * pow( q, p ) );
  float y = dot( b.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  return e * b.rgb / max( y, 1e-6 );
}
`;

const GATHER = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
${GRID}
uniform sampler3D uVox;
uniform sampler2D uA, uB, uDA, uDB;
${METERS}
uniform float uFrame, uKeep, uScale; uniform int uRays; // uScale: history made brighter or darker at once when the sources change
uniform vec3 uSunDir, uSunCol, uZen, uHor, uSea;
uniform int uNW; uniform vec4 uWa[ ${MAX_WIN} ], uWb[ ${MAX_WIN} ]; // centre + half width, outward normal + half height
uniform int uNL; uniform vec4 uLp[ ${MAX_LAMPS} ], uLc[ ${MAX_LAMPS} ], uLd[ ${MAX_LAMPS} ];
uniform int uNS; uniform vec4 uSp[ ${MAX_SOFT} ], uSq[ ${MAX_SOFT} ], uSc[ ${MAX_SOFT} ];
layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB; layout( location = 2 ) out vec4 oDA; layout( location = 3 ) out vec4 oDB;

uint seed;
float rnd() { seed = seed * 747796405u + 2891336453u; uint w = ( ( seed >> ( ( seed >> 28u ) + 4u ) ) ^ seed ) * 277803737u; return float( ( w >> 22u ) ^ w ) * 2.3283064365387e-10; }

// Steps through the blocks from p along d for at most len metres.
// Returns how much light gets through; stops at the first solid block.
float march( vec3 p, vec3 d, float len, out vec3 hit, out vec3 face, out vec4 what ) {
  vec3 g = ( p - VO ) / VC, inv = 1.0 / ( abs( d ) + 1e-7 ), st = sign( d );
  ivec3 c = ivec3( floor( g ) ), is = ivec3( st );
  vec3 tm = mix( fract( g ), 1.0 - fract( g ), step( 0.0, d ) ) * inv; // to the next block along each axis
  float t = 0.0, thru = 1.0, far = len / VC;
  face = -d; what = vec4( 0.0 ); hit = p;
  for ( int i = 0; i < 230; i ++ ) {
    vec3 m = step( tm, tm.yzx ) * step( tm, tm.zxy );
    if ( m.x > 0.5 ) { t = tm.x; tm.x += inv.x; c.x += is.x; face = vec3( -st.x, 0.0, 0.0 ); }
    else if ( m.y > 0.5 ) { t = tm.y; tm.y += inv.y; c.y += is.y; face = vec3( 0.0, -st.y, 0.0 ); }
    else { t = tm.z; tm.z += inv.z; c.z += is.z; face = vec3( 0.0, 0.0, -st.z ); }
    if ( t >= far ) return thru;
    if ( any( lessThan( c, ivec3( 0 ) ) ) || any( greaterThanEqual( c, VN ) ) ) { what.a = -1.0; return thru; }
    vec4 v = texelFetch( uVox, c, 0 );
    if ( v.a > 0.62 ) { what = v; hit = p + d * t * VC; return 0.0; }
    if ( v.a > 0.02 ) thru *= 1.0 - v.a * 0.8; // curtains and thin things
  }
  return thru;
}
bool solid( vec3 p ) { ivec3 c = ivec3( floor( ( p - VO ) / VC ) ); return texelFetch( uVox, clamp( c, ivec3( 0 ), VN - 1 ), 0 ).a > 0.62; }

vec3 sky( vec3 d ) {
  float s = max( dot( d, uSunDir ), 0.0 );
  vec3 c = d.y > 0.0 ? mix( uHor, uZen, pow( d.y, 0.45 ) ) : mix( uHor, uSea, min( 1.0, -d.y * 6.0 ) );
  return c + uSunCol * 0.012 * pow( s, 6.0 ) * step( 0.0, d.y );
}

vec4 a0, b0;
void add( inout vec4 a, inout vec4 b, vec3 c, vec3 d ) { float y = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); a += vec4( y, d * y ); b.rgb += c; }

void main() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  ivec3 M = ivec3( uG.xyz ); int cols = int( uAt.x );
  int sl = px.x / M.x + ( px.y / M.z ) * cols;
  ivec3 id = ivec3( px.x % M.x, sl, px.y % M.z );
  if ( sl >= M.y ) discard;
  vec3 p0 = VO + ( vec3( id ) + 0.5 ) * uG.w;
  if ( solid( p0 ) ) { oA = oB = oDA = oDB = vec4( 0.0 ); return; }
  seed = uint( id.x + id.y * 131 + id.z * 7919 ) * 1973u + uint( uFrame ) * 9277u + 26699u;
  // no surface near: nothing ever reads this meter
  vec4 a = vec4( 0.0 ), b = vec4( 0.0 ), da = vec4( 0.0 ), db = vec4( 0.0 );
  vec3 p = p0 + ( vec3( rnd(), rnd(), rnd() ) - 0.5 ) * uG.w * 0.8;
  if ( solid( p ) ) p = p0;
  vec3 hit, face; vec4 what;

  // what bounces: a few directions a frame, spread evenly by the golden ratio
  float u0 = rnd(), v0 = rnd();
  for ( int i = 0; i < uRays; i ++ ) {
    float u = fract( u0 + float( i ) / float( uRays ) ), v = fract( v0 + float( i ) * 0.61803399 );
    float y = 1.0 - 2.0 * u, r = sqrt( max( 0.0, 1.0 - y * y ) );
    vec3 d = vec3( cos( 6.2831853 * v ) * r, y, sin( 6.2831853 * v ) * r );
    float t = march( p, d, 20.0, hit, face, what );
    if ( what.a > 0.0 ) {
      vec3 q = hit + face * ( uG.w * 0.5 + 0.01 );
      vec4 m, c; vec3 e;
      meters( uA, uB, q, m, c ); e = falling( m, c, face );
      meters( uDA, uDB, q, m, c ); e += falling( m, c, face );
      add( a, b, what.rgb * what.rgb * e * uScale * 0.3183099 / float( uRays ), d );
    }
  }
  // the sky, by aiming at the windows
  float tot = 0.0, w[ ${MAX_WIN} ];
  for ( int i = 0; i < uNW; i ++ ) {
    vec3 d = uWa[ i ].xyz - p; float A = 4.0 * uWa[ i ].w * uWb[ i ].w, q = dot( d, d );
    w[ i ] = dot( d, uWb[ i ].xyz ) > 0.0 ? A * max( 0.08, dot( d, uWb[ i ].xyz ) / sqrt( q ) ) / ( q + A * 0.3 ) : 0.0;
    tot += w[ i ];
  }
  if ( tot > 0.0 ) for ( int s = 0; s < 2; s ++ ) {
    float z = rnd() * tot; int k = 0;
    for ( int i = 0; i < uNW; i ++ ) { if ( w[ i ] > 0.0 ) k = i; z -= w[ i ]; if ( z <= 0.0 ) break; }
    vec3 n = uWb[ k ].xyz, right = vec3( n.z, 0.0, -n.x );
    vec3 q = uWa[ k ].xyz + right * ( rnd() * 2.0 - 1.0 ) * uWa[ k ].w + vec3( 0.0, 1.0, 0.0 ) * ( rnd() * 2.0 - 1.0 ) * uWb[ k ].w;
    vec3 d = q - p; float l = length( d ); d /= l;
    float cs = dot( d, n );
    if ( cs > 0.0 ) {
      float T = march( p, d, l, hit, face, what );
      float om = min( 4.0 * uWa[ k ].w * uWb[ k ].w * cs / ( l * l ), 6.0 ) * tot / w[ k ];
      add( a, b, sky( d ) * T * 0.72 * om / ( 12.566371 * 2.0 ), d );
    }
  }
  // the sun
  if ( uSunCol.r > 0.001 ) {
    float T = march( p, uSunDir, 20.0, hit, face, what );
    if ( what.a < 0.0 ) add( da, db, uSunCol * T * 0.72 / 12.566371, uSunDir );
  }
  // lamps: pick one by how much it matters here
  tot = 0.0; float wk = 0.0; int k = -1;
  for ( int i = 0; i < uNL; i ++ ) {
    vec3 d = uLp[ i ].xyz - p; float q = dot( d, d ) + 0.01, wi = dot( uLc[ i ].rgb, vec3( 1.0 ) ) / q;
    if ( uLc[ i ].a > 0.5 && uLc[ i ].a < 1.5 ) wi *= smoothstep( uLd[ i ].w - 0.12, uLd[ i ].w + 0.15, dot( normalize( -d ), uLd[ i ].xyz ) );
    tot += wi;
    if ( wi > 0.0 && rnd() * tot <= wi ) { k = i; wk = wi; }
  }
  if ( k >= 0 ) {
    vec3 d = uLp[ k ].xyz - p; float l = length( d ); d /= l;
    float T = march( p, d, max( l - 0.12, 0.0 ), hit, face, what );
    float g = 1.0;
    if ( uLc[ k ].a > 0.5 && uLc[ k ].a < 1.5 ) g = smoothstep( uLd[ k ].w - 0.12, uLd[ k ].w + 0.15, dot( -d, uLd[ k ].xyz ) );
    else if ( uLc[ k ].a > 1.5 ) g = 0.42 + 1.1 * smoothstep( 0.5, 0.85, abs( d.y ) );
    add( da, db, uLc[ k ].rgb * T * g / ( l * l + 0.01 ) * tot / wk / 12.566371, d );
  }
  // soft lights: strips, coves, screens. They have no shadow map, so all their light comes from here
  if ( uNS > 0 ) {
    tot = 0.0; k = -1; vec3 best = vec3( 0.0 );
    for ( int i = 0; i < uNS; i ++ ) {
      vec3 s = uSp[ i ].xyz + uSq[ i ].xyz * ( rnd() * 2.0 - 1.0 ), d = s - p; float q = dot( d, d ) + 0.02;
      float wi = dot( uSc[ i ].rgb, vec3( 1.0 ) ) / q;
      tot += wi;
      if ( wi > 0.0 && rnd() * tot <= wi ) { k = i; wk = wi; best = s; }
    }
    if ( k >= 0 ) {
      vec3 d = best - p; float l = length( d ); d /= max( l, 1e-4 );
      float T = march( p, d, max( l - 0.16, 0.0 ), hit, face, what );
      add( a, b, uSc[ k ].rgb * T / ( l * l + 0.02 ) * tot / wk / 12.566371, d );
    }
  }
  b.a = db.a = 1.0;
  // one bad number would spread from bounce to bounce
  if ( ! ( dot( a, a ) + dot( b, b ) < 1e8 ) ) { a = vec4( 0.0 ); b = vec4( 0.0, 0.0, 0.0, 1.0 ); }
  if ( ! ( dot( da, da ) + dot( db, db ) < 1e8 ) ) { da = vec4( 0.0 ); db = vec4( 0.0, 0.0, 0.0, 1.0 ); }
  float f = uKeep;
  vec4 A0 = texelFetch( uA, px, 0 ), B0 = texelFetch( uB, px, 0 ), C0 = texelFetch( uDA, px, 0 ), D0 = texelFetch( uDB, px, 0 );
  A0 *= uScale; B0.rgb *= uScale; C0 *= uScale; D0.rgb *= uScale;
  if ( B0.a < 0.5 ) f = 0.0; // this spot was inside something a moment ago
  oA = mix( a, A0, f ); oB = mix( b, B0, f ); oDA = mix( da, C0, f ); oDB = mix( db, D0, f );
}`;

// Evens out the last noise between neighbouring meters, but never through a wall.
const SMOOTH = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
${GRID}
uniform sampler3D uVox; uniform sampler2D uA, uB; uniform vec4 uG, uAt;
layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB;
ivec2 at( ivec3 c, ivec3 M, int cols ) { return ivec2( ( c.y % cols ) * M.x + c.x, ( c.y / cols ) * M.z + c.z ); }
float block( vec3 p ) { return texelFetch( uVox, clamp( ivec3( floor( ( p - VO ) / VC ) ), ivec3( 0 ), VN - 1 ), 0 ).a; }
void main() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  ivec3 M = ivec3( uG.xyz ); int cols = int( uAt.x ), sl = px.x / M.x + ( px.y / M.z ) * cols;
  if ( sl >= M.y ) discard;
  ivec3 c = ivec3( px.x % M.x, sl, px.y % M.z );
  oA = texelFetch( uA, px, 0 ); oB = texelFetch( uB, px, 0 );
  vec3 p = VO + ( vec3( c ) + 0.5 ) * uG.w;
  bool dead = oB.a < 0.5;
  float W = dead ? 0.0 : 1.0;
  for ( int i = 0; i < 6; i ++ ) {
    ivec3 d = ivec3( 0 ); d[ i / 2 ] = i % 2 == 0 ? 1 : -1;
    ivec3 q = c + d;
    if ( any( lessThan( q, ivec3( 0 ) ) ) || any( greaterThanEqual( q, M ) ) ) continue;
    vec3 s = vec3( d ) * uG.w;
    if ( ! dead && max( block( p + s * 0.35 ), block( p + s * 0.65 ) ) > 0.62 ) continue;
    vec4 b = texelFetch( uB, at( q, M, cols ), 0 );
    if ( b.a < 0.5 ) continue;
    float w = dead ? 0.0 : 0.5;
    oA += texelFetch( uA, at( q, M, cols ), 0 ) * w; oB.rgb += b.rgb * w; W += w;
  }
  if ( W > 0.0 ) { oA /= W; oB.rgb /= W; }
  oB.a = dead ? 0.0 : 1.0;
}`;

const FULL = 'precision highp float; in vec3 position; void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

// Added to every material: bounced light from the meters, sun and lamps with their shadows,
// and the darkness of corners, read from the blocks.
const PARS = /* glsl */`
varying vec3 vWp;
uniform highp sampler3D uVox;
uniform sampler2D uSA, uSB;
${GRID}
${METERS}
uniform highp sampler2DShadow uSunMap, uLampMap;
uniform mat4 uSunMat; uniform vec3 uSunDir, uSunCol; uniform float uSunTexel;
uniform int uNL; uniform vec4 uLp[ ${MAX_LAMPS} ], uLc[ ${MAX_LAMPS} ], uLd[ ${MAX_LAMPS} ], uLt[ ${MAX_LAMPS} ];
uniform float uRef, uLampTexel; uniform vec3 uEnvGain; uniform vec3 uFill; // light on things outside the rooms, where no meter hangs
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float sunShade( vec3 p, vec3 n ) {
  vec4 q = uSunMat * vec4( p + n * 0.012 + uSunDir * 0.006, 1.0 );
  vec3 s = q.xyz * 0.5 + 0.5;
  if ( any( lessThan( s.xy, vec2( 0.0 ) ) ) || any( greaterThan( s.xy, vec2( 1.0 ) ) ) ) return 0.0;
  float a = ign( gl_FragCoord.xy ) * 6.2831853, t = 0.0;
  for ( int i = 0; i < 6; i ++ ) { float r = sqrt( ( float( i ) + 0.5 ) / 6.0 ) * 1.7, b = a + float( i ) * 2.3999632; t += textureLod( uSunMap, vec3( s.xy + vec2( cos( b ), sin( b ) ) * r * uSunTexel, s.z ), 0.0 ); }
  return t / 6.0;
}
float lampShade( int i, vec3 v, float far ) {
  // v runs from the lamp to the point; uLt: corner of its tiles, tile size, 1 = one tile looking down
  vec4 t = uLt[ i ];
  if ( t.z <= 0.0 ) return 1.0;
  vec3 a = abs( v ); vec2 uv, cell = vec2( 0.0 ); float m;
  if ( t.w > 0.5 ) { m = -v.y; if ( m < 0.02 ) return 0.0; uv = vec2( -v.x, v.z ) / m / 1.42; }
  else if ( a.x >= a.y && a.x >= a.z ) { m = a.x; uv = vec2( v.x > 0.0 ? v.z : -v.z, v.y ) / m; cell = vec2( v.x > 0.0 ? 0.0 : 1.0, 0.0 ); }
  else if ( a.y >= a.z ) { m = a.y; uv = vec2( -v.x, v.y > 0.0 ? -v.z : v.z ) / m; cell = vec2( v.y > 0.0 ? 2.0 : 0.0, v.y > 0.0 ? 0.0 : 1.0 ); }
  else { m = a.z; uv = vec2( v.z > 0.0 ? -v.x : v.x, v.y ) / m; cell = vec2( v.z > 0.0 ? 1.0 : 2.0, 1.0 ); }
  float z = ( far + 0.02 - 2.0 * far * 0.02 / m ) / ( far - 0.02 );
  float an = ign( gl_FragCoord.xy + 17.0 ) * 6.2831853, s = 0.0, e = 1.5 * uLampTexel / t.z;
  for ( int k = 0; k < 4; k ++ ) {
    float r = sqrt( ( float( k ) + 0.5 ) / 4.0 ), b = an + float( k ) * 2.3999632;
    vec2 w = clamp( uv * 0.5 + 0.5 + vec2( cos( b ), sin( b ) ) * r * e, vec2( uLampTexel / t.z ), vec2( 1.0 - uLampTexel / t.z ) );
    s += textureLod( uLampMap, vec3( t.xy + ( cell + w ) * t.z, z * 0.5 + 0.5 ), 0.0 );
  }
  return s * 0.25;
}
// whether there are meters round here at all
float seenBy( vec3 p ) {
  vec3 g = ( p - VO ) / uG.w; float y = clamp( g.y - 0.5, 0.0, uG.y - 1.0 ), y0 = min( floor( y ), uG.y - 2.0 ); vec4 a = vec4( 0.0 ), b = vec4( 0.0 );
  slice( uSA, uSB, g, y0, 1.0 - y + y0, a, b ); slice( uSA, uSB, g, y0 + 1.0, y - y0, a, b );
  vec2 far = VO.xz + vec2( VN.xz ) * VC; // beyond the sides of the grid; above and below, the nearest meters will do
  return p.x > VO.x + 0.1 && p.z > VO.z + 0.1 && p.x < far.x - 0.1 && p.z < far.y - 0.1 ? b.a * 6.0 : 0.0;
}
// how closed-in a point is, from the blocks within 30 cm of it
float nook( vec3 p, vec3 n ) {
  vec3 t = normalize( abs( n.y ) < 0.9 ? cross( n, vec3( 0.0, 1.0, 0.0 ) ) : vec3( 1.0, 0.0, 0.0 ) ), b = cross( n, t );
  vec3 k = 1.0 / ( vec3( VN ) * VC ), o = p - VO; float s = 0.0;
  s += textureLod( uVox, ( o + n * 0.13 ) * k, 0.0 ).a * 0.42;
  s += textureLod( uVox, ( o + n * 0.27 ) * k, 0.0 ).a * 0.3;
  s += ( textureLod( uVox, ( o + n * 0.12 + t * 0.12 ) * k, 0.0 ).a + textureLod( uVox, ( o + n * 0.12 - t * 0.12 ) * k, 0.0 ).a + textureLod( uVox, ( o + n * 0.12 + b * 0.12 ) * k, 0.0 ).a + textureLod( uVox, ( o + n * 0.12 - b * 0.12 ) * k, 0.0 ).a ) * 0.055;
  return clamp( 1.0 - s, 0.2, 1.0 );
}
`;
const BODY = /* glsl */`
#include <lights_fragment_maps>
{
  vec3 nW = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), gW = normalize( ( vec4( nonPerturbedNormal, 0.0 ) * viewMatrix ).xyz );
  vec4 mA, mB;
  meters( uSA, uSB, vWp + gW * uG.w * 0.55, mA, mB );
  vec3 low = mix( uFill, falling( mA, mB, nW ), clamp( seenBy( vWp + gW * uG.w * 0.55 ), 0.0, 1.0 ) );
  float ao = nook( vWp, gW );
  #ifdef USE_AO_ATTR
    #ifdef THIN
      ao = mix( ao, 1.0, 0.75 ) * mix( vAo, 1.0, 0.35 );
    #else
      ao *= vAo;
    #endif
  #endif
  float sd = dot( uSunDir, gW );
  #ifdef THIN
    // curtains: some of the light behind them comes through
    vec4 tA, tB; meters( uSA, uSB, vWp - gW * uG.w * 0.75, tA, tB );
    low += falling( tA, tB, -nW ) * 0.5;
    if ( uSunCol.r > 0.001 && sd < 0.0 ) reflectedLight.directDiffuse += uSunCol * 0.72 * 0.4 * -sd * sunShade( vWp, -gW ) * RECIPROCAL_PI * material.diffuseColor;
  #endif
  low *= ao;
  if ( uSunCol.r > 0.001 && sd > 0.0 ) {
    IncidentLight L; L.visible = true; L.direction = normalize( ( viewMatrix * vec4( uSunDir, 0.0 ) ).xyz );
    L.color = uSunCol * 0.72 * sunShade( vWp, gW );
    if ( L.color.r > 0.0 ) RE_Direct( L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
  for ( int i = 0; i < uNL; i ++ ) {
    vec3 v = uLp[ i ].xyz - vWp; float d2 = dot( v, v ), far = uLp[ i ].w;
    if ( d2 > far * far ) continue;
    float l = sqrt( d2 ); vec3 d = v / l;
    if ( dot( d, gW ) <= 0.0 ) continue;
    float g = 1.0, ty = uLc[ i ].a;
    if ( ty > 0.5 && ty < 1.5 ) { g = smoothstep( uLd[ i ].w - 0.12, uLd[ i ].w + 0.15, dot( -d, uLd[ i ].xyz ) ); if ( g <= 0.0 ) continue; }
    else if ( ty > 1.5 ) g = 0.42 + 1.1 * smoothstep( 0.5, 0.85, abs( d.y ) ); // a shade: more light up and down than sideways
    float edge = 1.0 - d2 / ( far * far ); edge *= edge;
    float s = lampShade( i, -v + gW * ( 0.008 + 0.013 * l ), far );
    if ( s <= 0.0 ) continue;
    IncidentLight L; L.visible = true; L.direction = normalize( ( viewMatrix * vec4( d, 0.0 ) ).xyz );
    L.color = uLc[ i ].rgb * g * s * edge / ( d2 + 0.01 );
    RE_Direct( L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
  iblIrradiance = vec3( 0.0 ); irradiance = vec3( 0.0 );
  float seen = clamp( dot( low, vec3( 0.2126, 0.7152, 0.0722 ) ) / uRef, 0.05, 1.6 );
  radiance = pow( max( radiance, 0.0 ), vec3( 2.2 ) ) * uEnvGain * seen; // reflections are captured as they look on screen
  reflectedLight.indirectDiffuse += low * RECIPROCAL_PI * material.diffuseColor;
}`;

const kelvins = (k) => { // colour of a glowing body, linear, equal brightness
  const t = k / 100, c = (v) => Math.min(1, Math.max(0, v / 255)), l = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  const q = [l(c(r)), l(c(g)), l(c(b))], y = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2];
  return q.map((v) => v / y);
};
export { kelvins };

export class Light {
  constructor(renderer, { small = false } = {}) {
    this.r = renderer;
    this.small = small;
    const g = small ? 0.2 : 0.2, M = N.map((n) => Math.round((n * CELL) / g)), cols = Math.ceil(Math.sqrt((M[1] * M[2]) / M[0])), rows = Math.ceil(M[1] / cols);
    this.size = [M[0] * cols, M[2] * rows];
    this.data = new Uint8Array(N[0] * N[1] * N[2] * 4);
    this.vox = new THREE.Data3DTexture(this.data, ...N);
    Object.assign(this.vox, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
    const rt = (count) => new THREE.WebGLRenderTarget(...this.size, { count, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.now = rt(4); this.next = rt(4); this.calm = rt(2);
    const vec = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    const depth = (w, h) => {
      const t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
      t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      t.depthTexture.compareFunction = THREE.LessEqualCompare;
      t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
      return t;
    };
    this.sunSize = small ? 1536 : 3072;
    this.lampSize = small ? 2048 : 4096;
    this.sunRT = depth(this.sunSize, this.sunSize);
    this.lampRT = depth(this.lampSize, this.lampSize);
    this.u = {
      uVox: { value: this.vox }, uG: { value: new THREE.Vector4(...M, g) }, uAt: { value: new THREE.Vector4(cols, 1 / this.size[0], 1 / this.size[1], 0) },
      uSA: { value: this.calm.textures[0] }, uSB: { value: this.calm.textures[1] }, uA: { value: null }, uB: { value: null }, uDA: { value: null }, uDB: { value: null },
      uFrame: { value: 0 }, uKeep: { value: 0 }, uScale: { value: 1 }, uRays: { value: small ? 3 : 8 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3() }, uZen: { value: new THREE.Vector3(1, 1, 1) }, uHor: { value: new THREE.Vector3(1, 1, 1) }, uSea: { value: new THREE.Vector3(1, 1, 1) },
      uNW: { value: 0 }, uWa: { value: vec(MAX_WIN) }, uWb: { value: vec(MAX_WIN) },
      uNL: { value: 0 }, uLp: { value: vec(MAX_LAMPS) }, uLc: { value: vec(MAX_LAMPS) }, uLd: { value: vec(MAX_LAMPS) }, uLt: { value: vec(MAX_LAMPS) },
      uNS: { value: 0 }, uSp: { value: vec(MAX_SOFT) }, uSq: { value: vec(MAX_SOFT) }, uSc: { value: vec(MAX_SOFT) },
      uSunMap: { value: this.sunRT.depthTexture }, uLampMap: { value: this.lampRT.depthTexture }, uSunMat: { value: new THREE.Matrix4() }, uSunTexel: { value: 1 / this.sunSize }, uLampTexel: { value: 1 / this.lampSize },
      uRef: { value: 0.3 }, uEnvGain: { value: new THREE.Vector3(0.3, 0.3, 0.3) }, uFill: { value: new THREE.Vector3() }, uWhite: { value: new THREE.Vector3(1, 1, 1) },
    };
    const pass = (fragmentShader) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader, uniforms: this.u, depthTest: false, depthWrite: false });
    this.gather = pass(GATHER); this.smooth = pass(SMOOTH);
    const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri, this.gather); this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene().add(this.quad); this.quadCam = new THREE.Camera();
    this.age = 0; this.frame = 0;
    // what throws shadows: added by the builder, drawn with one plain material
    this.casters = new THREE.Scene();
    this.dark = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    this.lampCam = new THREE.PerspectiveCamera(90, 1, 0.02, 8);
    this.sunDirty = true; this.queue = new Set(); this.lamps = [];
    for (const t of [this.sunRT, this.lampRT]) { renderer.setRenderTarget(t); renderer.clear(true, true, false); }
    renderer.setRenderTarget(null);
  }

  // ------------------------------------------------ the blocks
  // boxes: { p: centre, h: half sizes, q: turn about y (or a 3x3 matrix as 9 numbers), c: [r, g, b] 0..1 linear, a: how solid }
  fill(boxes, into = this.data) {
    const [nx, ny, nz] = N;
    for (const b of boxes) {
      const [px, py, pz] = b.p, m = b.m, h = b.h;
      const ex = m ? Math.abs(m[0]) * h[0] + Math.abs(m[1]) * h[1] + Math.abs(m[2]) * h[2] : h[0];
      const ey = m ? Math.abs(m[3]) * h[0] + Math.abs(m[4]) * h[1] + Math.abs(m[5]) * h[2] : h[1];
      const ez = m ? Math.abs(m[6]) * h[0] + Math.abs(m[7]) * h[1] + Math.abs(m[8]) * h[2] : h[2];
      const x0 = Math.max(0, Math.floor((px - ex - ORG[0]) / CELL - 0.5)), x1 = Math.min(nx - 1, Math.ceil((px + ex - ORG[0]) / CELL - 0.5));
      const y0 = Math.max(0, Math.floor((py - ey - ORG[1]) / CELL - 0.5)), y1 = Math.min(ny - 1, Math.ceil((py + ey - ORG[1]) / CELL - 0.5));
      const z0 = Math.max(0, Math.floor((pz - ez - ORG[2]) / CELL - 0.5)), z1 = Math.min(nz - 1, Math.ceil((pz + ez - ORG[2]) / CELL - 0.5));
      const cr = Math.sqrt(b.c[0]) * 255, cg = Math.sqrt(b.c[1]) * 255, cb = Math.sqrt(b.c[2]) * 255, al = b.a ?? 1;
      // share of a block that a side this thin can fill
      const tx = Math.min(1, (2 * h[0]) / CELL), ty = Math.min(1, (2 * h[1]) / CELL), tz = Math.min(1, (2 * h[2]) / CELL);
      for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const X = ORG[0] + (i + 0.5) * CELL - px, Y = ORG[1] + (j + 0.5) * CELL - py, Z = ORG[2] + (k + 0.5) * CELL - pz;
        const u = Math.abs(m ? m[0] * X + m[3] * Y + m[6] * Z : X), v = Math.abs(m ? m[1] * X + m[4] * Y + m[7] * Z : Y), w = Math.abs(m ? m[2] * X + m[5] * Y + m[8] * Z : Z);
        const fx = Math.min(tx, 0.5 + (h[0] - u) / CELL), fy = Math.min(ty, 0.5 + (h[1] - v) / CELL), fz = Math.min(tz, 0.5 + (h[2] - w) / CELL);
        if (fx <= 0 || fy <= 0 || fz <= 0) continue;
        const f = fx * fy * fz * al, o = ((k * ny + j) * nx + i) * 4, was = into[o + 3] / 255, t = f / Math.max(f + was, 1e-6);
        into[o] += (cr - into[o]) * t; into[o + 1] += (cg - into[o + 1]) * t; into[o + 2] += (cb - into[o + 2]) * t;
        into[o + 3] = Math.min(255, (was + f) * 255);
      }
    }
  }
  // The shell stays, furniture comes and goes on top of it.
  setShell(boxes) { this.shell = new Uint8Array(this.data.length); this.fill(boxes, this.shell); }
  setBlocks(boxes) { this.data.set(this.shell); this.fill(boxes); this.vox.needsUpdate = true; }

  // ------------------------------------------------ sources
  setWindows(list) {
    this.u.uNW.value = Math.min(MAX_WIN, list.length);
    list.slice(0, MAX_WIN).forEach((w, i) => { this.u.uWa.value[i].set(...w.p, w.w / 2); this.u.uWb.value[i].set(...w.n, w.h / 2); });
  }
  setSun(dir, col) {
    if (this.u.uSunDir.value.distanceToSquared(dir) > 1e-7 || this.sunDirty) {
      this.u.uSunDir.value.copy(dir);
      this.sunDirty = true;
    }
    this.u.uSunCol.value.set(...col);
  }
  setSky(zen, hor, sea) { this.u.uZen.value.set(...zen); this.u.uHor.value.set(...hor); this.u.uSea.value.set(...sea); }

  // lamps: { p, c: [r, g, b] candela-ish, kind: 'point' | 'spot' | 'shade' | 'soft', far, span, fine, key }
  setLamps(list) {
    const hard = list.filter((l) => l.kind !== 'soft').slice(0, MAX_LAMPS), soft = list.filter((l) => l.kind === 'soft').slice(0, MAX_SOFT);
    this.u.uNL.value = hard.length; this.u.uNS.value = soft.length;
    // tiles for the shadows: fine lanterns get the most
    const S = this.lampSize, big = S / 8, order = hard.map((l, i) => [l, i]).sort((a, b) => (b[0].fine ? 1 : 0) - (a[0].fine ? 1 : 0) || (a[0].kind === 'spot') - (b[0].kind === 'spot'));
    let x = 0, y = 0, row = 0;
    const put = (w, h) => { if (x + w > S) { x = 0; y += row; row = 0; } if (y + h > S) return null; const at = [x, y]; x += w; row = Math.max(row, h); return at; };
    const omni = hard.filter((l) => l.kind !== 'spot').length, t = omni > 10 ? big / 2 : big;
    for (const [l, i] of order) {
      const s = l.kind === 'spot' ? big / 2 : l.fine ? big : t, at = put(l.kind === 'spot' ? s : s * 3, l.kind === 'spot' ? s : s * 2) ?? null;
      this.u.uLp.value[i].set(...l.p, l.far ?? 6);
      this.u.uLc.value[i].set(...l.c, l.kind === 'spot' ? 1 : l.kind === 'shade' ? 2 : 0);
      this.u.uLd.value[i].set(0, -1, 0, l.cone ?? 0.74);
      this.u.uLt.value[i].set(at ? at[0] / S : 0, at ? at[1] / S : 0, at ? s / S : 0, l.kind === 'spot' ? 1 : 0);
      l.tile = at && [...at, s];
      const sig = `${l.p.map((v) => v.toFixed(3))}|${l.tile}`;
      if (l.key.sig !== sig) { l.key.sig = sig; this.queue.add(l.key); }
      l.key.lamp = l;
    }
    soft.forEach((l, i) => { this.u.uSp.value[i].set(...l.p, 0); this.u.uSq.value[i].set(...(l.span ?? [0, 0, 0]), 0); this.u.uSc.value[i].set(...l.c, 0); });
    this.lamps = hard;
  }
  // Something moved between two places: redraw the shadows of the lamps near it.
  moved(...spheres) {
    this.sunDirty = true;
    for (const l of this.lamps) if (spheres.some(([x, y, z, r]) => Math.hypot(l.p[0] - x, l.p[1] - y, l.p[2] - z) < r + (l.far ?? 6))) this.queue.add(l.key);
  }

  // Call after any change. from: 0 catches up from scratch, 40 is a small nudge.
  wake(from = 0) { this.age = Math.min(this.age, Math.max(from, this.age > 0 ? 1 : 0)); }

  // Roughly how much light comes in, in kilolumens. When that jumps (noon to
  // night) the light already bouncing about is scaled to match, or it would
  // take seconds to die away.
  power() {
    const u = this.u, Y = (v) => 0.2126 * v.x + 0.7152 * v.y + 0.0722 * v.z, d = u.uSunDir.value, sky = 0.8 * (Y(u.uZen.value) + Y(u.uHor.value));
    let p = 0;
    for (let i = 0; i < u.uNW.value; i++) { const a = u.uWa.value[i], n = u.uWb.value[i]; p += 4 * a.w * n.w * 0.72 * (sky + Math.max(0, n.x * d.x + n.y * d.y + n.z * d.z) * Y(u.uSunCol.value)); }
    for (let i = 0; i < u.uNL.value; i++) p += Y(u.uLc.value[i]) * (u.uLc.value[i].w === 1 ? 6.28 * (1 - u.uLd.value[i].w) : 12.57);
    for (let i = 0; i < u.uNS.value; i++) p += Y(u.uSc.value[i]) * 6.6;
    return Math.max(p, 1e-4);
  }
  get settled() { return this.age > (this.small ? 230 : 200) && !this.queue.size && !this.sunDirty; }

  shadows(max = 2) {
    const r = this.r, scene = this.casters;
    const auto = r.autoClear, tone = r.toneMapping;
    r.autoClear = false;
    scene.overrideMaterial = this.dark;
    if (this.sunDirty && this.u.uSunCol.value.x > 0.001) {
      const d = this.u.uSunDir.value, c = this.sunCam;
      c.position.set(6.6, 1.3, 4.6).addScaledVector(d, 16);
      c.up.set(0, Math.abs(d.y) > 0.98 ? 0 : 1, Math.abs(d.y) > 0.98 ? 1 : 0);
      c.lookAt(6.6, 1.3, 4.6);
      c.updateMatrixWorld();
      // fit the flat tightly, so every texel counts
      const v = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const X of [-0.1, 13.4]) for (const Y of [-0.1, 2.75]) for (const Z of [-0.1, 9.4]) { v.set(X, Y, Z).applyMatrix4(c.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      Object.assign(c, { left: x0, right: x1, bottom: y0, top: y1 }); c.updateProjectionMatrix();
      this.u.uSunMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      r.setRenderTarget(this.sunRT); r.clear(true, true, false); r.render(scene, c);
    }
    this.sunDirty = false;
    let n = 0;
    for (const key of this.queue) {
      if (n >= max) break;
      this.queue.delete(key);
      const l = key.lamp;
      if (!l?.tile || !this.lamps.includes(l)) continue;
      const [x, y, s] = l.tile, cam = this.lampCam, rt = this.lampRT;
      cam.far = l.far ?? 6; cam.position.set(...l.p);
      const hide = l.mute?.filter((o) => o.visible) ?? [];
      for (const o of hide) o.visible = false;
      const look = l.kind === 'spot' ? [[0, 0, [0, -1, 0], [0, 0, 1]]] : [[0, 0, [1, 0, 0], [0, 1, 0]], [1, 0, [-1, 0, 0], [0, 1, 0]], [2, 0, [0, 1, 0], [0, 0, -1]], [0, 1, [0, -1, 0], [0, 0, 1]], [1, 1, [0, 0, 1], [0, 1, 0]], [2, 1, [0, 0, -1], [0, 1, 0]]];
      cam.fov = l.kind === 'spot' ? (2 * Math.atan(1.42) * 180) / Math.PI : 90;
      cam.updateProjectionMatrix();
      rt.scissorTest = true;
      for (const [i, j, d, up] of look) {
        rt.viewport.set(x + i * s, y + j * s, s, s); rt.scissor.copy(rt.viewport);
        cam.up.set(...up); cam.lookAt(l.p[0] + d[0], l.p[1] + d[1], l.p[2] + d[2]);
        r.setRenderTarget(rt); r.clear(true, true, false); r.render(scene, cam);
      }
      for (const o of hide) o.visible = true;
      n++;
    }
    scene.overrideMaterial = null;
    r.setRenderTarget(null); r.autoClear = auto; r.toneMapping = tone;
    return n;
  }

  // One round of light. Fresh scenes change fast, settled ones only sharpen.
  step() {
    const r = this.r, u = this.u, auto = r.autoClear;
    this.shadows(this.small ? 1 : 3);
    u.uFrame.value = ++this.frame % 65536;
    u.uKeep.value = this.age < 1 ? 0 : this.age < 60 ? 0.76 : 1 - 1 / (4 + 0.9 * (Math.min(this.age, 400) - 60));
    const p = this.power(); u.uScale.value = this.age < 1 ? 0 : p / (this.was ?? p); this.was = p;
    this.age++;
    [u.uA.value, u.uB.value, u.uDA.value, u.uDB.value] = this.now.textures;
    r.autoClear = false;
    this.quad.material = this.gather;
    r.setRenderTarget(this.next); r.render(this.quadScene, this.quadCam);
    [this.now, this.next] = [this.next, this.now];
    [u.uA.value, u.uB.value] = this.now.textures;
    this.quad.material = this.smooth;
    r.setRenderTarget(this.calm); r.render(this.quadScene, this.quadCam);
    r.setRenderTarget(null);
    r.autoClear = auto;
  }

  // Teaches a standard material to use all this. extra: more changes to the shader.
  patch(m, extra) {
    m.defines = { ...m.defines, LIVE_WB: '' };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = 'varying vec3 vWp;\n#ifdef USE_AO_ATTR\nattribute float aAo; varying float vAo;\n#endif\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n#ifdef USE_AO_ATTR\nvAo = aAo;\n#endif');
      sh.fragmentShader = '#ifdef USE_AO_ATTR\nvarying float vAo;\n#endif\n' + PARS + sh.fragmentShader.replace('#include <lights_fragment_maps>', BODY);
      extra?.(sh);
    };
    const own = m.customProgramCacheKey?.();
    m.customProgramCacheKey = () => 'lit' + (extra ? extra.key ?? String(extra) : '') + (typeof own === 'string' && own.length < 40 ? own : '');
    return m;
  }

  dispose() {
    for (const t of [this.now, this.next, this.calm, this.sunRT, this.lampRT, this.vox, this.gather, this.smooth, this.dark]) t.dispose();
  }
}
