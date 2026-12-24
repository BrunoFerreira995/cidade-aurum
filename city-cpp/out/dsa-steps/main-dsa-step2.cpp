// CIDADE AURUM — renderizador software nativo em C++ + benchmark de 1 000 000 de frames.
// Versão simplificada e otimizada da cena do filme (mesma avenida, edifícios, néons, candeeiros,
// 12 carros com semáforo, 70 pessoas, chuva, arco de luz em 600 s). Sem dependências externas.
//
//   ./city_bench                         benchmark: 1 000 000 frames a 270×480 (loop de 600 s a 30 fps)
//   ./city_bench --frames 2000           benchmark curto
//   ./city_bench --ppm out.ppm --at 150  um frame num instante do filme → PPM
//   ./city_bench --seq dir --n 90        sequência de frames 0..n-1 → PPM (para ffmpeg)
//   ./city_bench --w 1080 --h 1920 --frames 300   medir em Full HD
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

// ───────────────────────────── constantes do filme ─────────────────────────────
static const float FILM_DUR = 600.0f, FPS = 30.0f, TAU = 6.28318530718f;
static const int SIG_T = 15; // ciclo do semáforo (s)
static const float SIG_GREEN = 7.6f;
static bool gProf = false; static double gProfT[8] = {0}, gPart[3] = {0}; static long long gStat[8] = {0};
static inline double nowS() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }


// ───────────────────────────── util ─────────────────────────────
static inline float clampf(float x, float a, float b) { return x < a ? a : (x > b ? b : x); }
static inline float lerpf(float a, float b, float k) { return a + (b - a) * k; }
static inline float smoothstepf(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0.f, 1.f); return t * t * (3.f - 2.f * t); }
static inline int imod(int a, int m) { int r = a % m; return r < 0 ? r + m : r; }
static inline float fmodp(float x, float m) { float r = fmodf(x, m); return r < 0 ? r + m : r; }

struct V3 { float x, y, z; };
static inline V3 v3(float x, float y, float z) { return {x, y, z}; }
static inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot3(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V3 cross3(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V3 norm3(V3 a) { float l = 1.f / sqrtf(dot3(a, a) + 1e-20f); return {a.x * l, a.y * l, a.z * l}; }

struct Col { float r, g, b; };
static inline Col lerpC(Col a, Col b, float k) { return {lerpf(a.r, b.r, k), lerpf(a.g, b.g, k), lerpf(a.b, b.b, k)}; }
static inline Col mulC(Col a, float s) { return {a.r * s, a.g * s, a.b * s}; }
static inline Col addC(Col a, Col b) { return {a.r + b.r, a.g + b.g, a.b + b.b}; }

static float powLut[256]; // sRGB 8-bit → linear
static void initPow() { for (int i = 0; i < 256; i++) powLut[i] = powf(i / 255.f, 2.2f); }
static inline Col linHex(uint32_t h) { return {powLut[(h >> 16) & 255], powLut[(h >> 8) & 255], powLut[h & 255]}; }
static uint32_t parseHex(const char* s) { return (uint32_t)strtoul(s[0] == '#' ? s + 1 : s, nullptr, 16); }

// mulberry32 — o mesmo PRNG determinístico do filme (src/lib.js)
struct Rng {
  uint32_t s;
  explicit Rng(uint32_t seed) : s(seed) {}
  float next() {
    s += 0x6D2B79F5u; uint32_t t = s;
    t = (uint32_t)((t ^ (t >> 15)) * (t | 1u));
    t ^= t + (uint32_t)((t ^ (t >> 7)) * (t | 61u));
    return (float)((t ^ (t >> 14)) >> 8) * (1.f / 16777216.f);
  }
};
static inline float hashf(uint32_t x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return (float)(x >> 8) * (1.f / 16777216.f); }

// ───────────────────────────── pool de threads ─────────────────────────────
struct Pool {
  int T; std::vector<std::thread> th; std::mutex m; std::condition_variable cv, cvDone;
  void (*fn)(void*, int) = nullptr; void* ctx = nullptr; int gen = 0, done = 0; bool stop = false;
  explicit Pool(int n) : T(n) { for (int i = 1; i < T; i++) th.emplace_back([this, i] { worker(i); }); }
  ~Pool() { { std::lock_guard<std::mutex> lk(m); stop = true; gen++; } cv.notify_all(); for (auto& t : th) t.join(); }
  void worker(int id) {
    int my = 0;
    for (;;) {
      { std::unique_lock<std::mutex> lk(m); cv.wait(lk, [&] { return gen != my; }); my = gen; if (stop) return; }
      fn(ctx, id);
      { std::lock_guard<std::mutex> lk(m); if (++done == T - 1) cvDone.notify_one(); }
    }
  }
  void run(void (*f)(void*, int), void* c) {
    if (T <= 1) { f(c, 0); return; }
    { std::lock_guard<std::mutex> lk(m); fn = f; ctx = c; done = 0; gen++; }
    cv.notify_all();
    f(c, 0);
    std::unique_lock<std::mutex> lk(m); cvDone.wait(lk, [&] { return done == T - 1; });
  }
};

// ───────────────────────────── estado de luz (keyframes do filme) ─────────────────────────────
struct Key { float t; Col top, mid, hor, fog; float hi, ki, neon, win, rain, stars, lamp, wet; };
static std::vector<Key> KEYS;
static void initKeys() {
  struct Raw { float t; const char *top, *mid, *hor, *fog; float hi, ki, neon, win, rain, stars, lamp, wet; };
  static const Raw raw[] = {
    {0, "#1a1e4c", "#6a3f72", "#ff9c58", "#3b2a4c", 0.85f, 1.3f, 0.72f, 0.75f, 0.f, 0.35f, 0.55f, 0.05f},
    {45, "#101a44", "#3b2c64", "#e06e50", "#242346", 0.68f, 0.8f, 0.93f, 0.95f, 0.f, 0.6f, 0.85f, 0.14f},
    {85, "#050a20", "#0a1334", "#18265a", "#0b1228", 0.52f, 0.6f, 1.f, 1.f, 0.f, 1.f, 1.f, 0.38f},
    {350, "#050a20", "#0a1334", "#18265a", "#0b1228", 0.52f, 0.6f, 1.f, 1.f, 0.f, 1.f, 1.f, 0.4f},
    {384, "#040811", "#091120", "#14203a", "#0d1626", 0.5f, 0.5f, 1.05f, 1.05f, 1.f, 0.12f, 1.1f, 1.f},
    {454, "#040811", "#091120", "#14203a", "#0d1626", 0.5f, 0.5f, 1.05f, 1.05f, 1.f, 0.12f, 1.1f, 1.f},
    {486, "#0a1230", "#2a2a5c", "#b2546c", "#2a2444", 0.66f, 0.85f, 0.82f, 0.85f, 0.1f, 0.4f, 0.8f, 0.8f},
    {530, "#182a5c", "#7a4a6a", "#ffb262", "#4a3550", 0.8f, 1.25f, 0.55f, 0.6f, 0.f, 0.1f, 0.5f, 0.5f},
    {600, "#182a5c", "#7a4a6a", "#ffb262", "#4a3550", 0.8f, 1.25f, 0.55f, 0.6f, 0.f, 0.1f, 0.5f, 0.5f},
  };
  for (auto& r : raw) {
    Key k; k.t = r.t; k.top = linHex(parseHex(r.top)); k.mid = linHex(parseHex(r.mid)); k.hor = linHex(parseHex(r.hor)); k.fog = linHex(parseHex(r.fog));
    k.hi = r.hi; k.ki = r.ki; k.neon = r.neon; k.win = r.win; k.rain = r.rain; k.stars = r.stars; k.lamp = r.lamp; k.wet = r.wet; KEYS.push_back(k);
  }
}
struct State { Col top, mid, hor, fog; float neon, win, rain, stars, lamp, wet; };
static void sampleState(float t, State& s) {
  t = clampf(t, 0.f, 600.f);
  int lo = 0, hi = (int)KEYS.size() - 2; // binary search: maior i com KEYS[i].t <= t
  while (lo < hi) { int mid = (lo + hi + 1) >> 1; if (KEYS[mid].t <= t) lo = mid; else hi = mid - 1; }
  int i = lo;
  const Key& a = KEYS[i]; const Key& b = KEYS[i + 1];
  float k = smoothstepf(a.t, b.t, t);
  s.top = lerpC(a.top, b.top, k); s.mid = lerpC(a.mid, b.mid, k); s.hor = lerpC(a.hor, b.hor, k); s.fog = lerpC(a.fog, b.fog, k);
  s.neon = lerpf(a.neon, b.neon, k); s.win = lerpf(a.win, b.win, k); s.rain = lerpf(a.rain, b.rain, k); s.stars = lerpf(a.stars, b.stars, k);
  s.lamp = lerpf(a.lamp, b.lamp, k); s.wet = lerpf(a.wet, b.wet, k);
}

// ───────────────────────────── cena ─────────────────────────────
struct Quad { V3 p[4]; Col c[4]; };
struct Tri { float x[3], y[3], z[3]; float r[3], g[3], b[3]; };
struct Spr { float cx, cy, rx, ry, irx, iry, r, g, b, a; };
struct Streak { float cx, cy, len, w, r, g, b, a; };

struct Win { float y0, y1, z0, z1; Col c; };
struct Bld { int side; float z0, len, h; int shop; std::vector<Win> wins; Col wall, wallTop, shopCol, signCol; float shopY0, shopY1; };
struct Sign { int side; float z, y, h; Col c; float ph; };
struct Car { float arr[12002]; int dir; float lane, vmax; Col col; bool taxi; };
struct Person {
  int kind; // 0 walk, 1 cross, 2 idle, 3 musician
  float x, z0, speed, ph0, za, zb, p0, ry, scale; int side, dir;
  Col coat, pants, skin, hair, umb; bool hasUmb;
};

static std::vector<Bld> BLDS; static std::vector<Sign> SIGNS; static std::vector<Car> CARS; static std::vector<Person> PEOPLE;
static std::vector<float> LAMPZ;
static Col COATS[16], PANTS[8], SKINS[8], HAIRS[11], SHIRTS[8], SCARVES[7], UMB[8], SHOPS[12];
static const char* SHOPS_HEX[12] = {"#ffb347", "#37d5e9", "#ff5f9e", "#b58cff", "#ffd166", "#ffd166", "#ffb347", "#37d5e9", "#ff9a52", "#5cf2b8", "#ff5f9e", "#ffc35a"};

static void initPalettes() {
  uint32_t coats[16] = {0x1b2a4a, 0x22262e, 0x7a2438, 0xb07a3c, 0xd8cbb0, 0x1f6f78, 0xc8323c, 0xd9a03c, 0x4a5a3a, 0x8a94a6, 0xd86a8a, 0xe8e4da, 0x2e3f66, 0x5a2f4a, 0x141a26, 0x6a2a2a};
  uint32_t pants[8] = {0x161b28, 0x23283a, 0x2a2233, 0x3a3f52, 0x1e2530, 0x2e2a3a, 0x4a4e5a, 0x6a5a4a};
  uint32_t skins[8] = {0xf1c9a5, 0xe6b892, 0xd9a377, 0xc08a5e, 0xa8714b, 0x8a5a3a, 0x7a4a2e, 0x5a3620};
  uint32_t hairs[11] = {0x14100e, 0x241812, 0x3a2416, 0x4a2e1a, 0x5a3a20, 0x6b4a2a, 0x8a6a3a, 0x9c7a4a, 0x0c0c10, 0x7a2e18, 0x2a2a2e};
  uint32_t shirts[8] = {0xe8e4da, 0x37d5e9, 0xd9a03c, 0xc8323c, 0x1b2a4a, 0xd86a8a, 0x5cf2b8, 0x8a94a6};
  uint32_t scarves[7] = {0xc8323c, 0x37d5e9, 0xe8e4da, 0xd9a03c, 0xd86a8a, 0x1f6f78, 0xb58cff};
  uint32_t umb[8] = {0xd8cbb0, 0x37d5e9, 0xc8323c, 0xd9a03c, 0x1b2a4a, 0xe8e4da, 0xd86a8a, 0x1f6f78};
  for (int i = 0; i < 16; i++) COATS[i] = linHex(coats[i]);
  for (int i = 0; i < 8; i++) { PANTS[i] = linHex(pants[i]); SKINS[i] = linHex(skins[i]); SHIRTS[i] = linHex(shirts[i]); UMB[i] = linHex(umb[i]); }
  for (int i = 0; i < 11; i++) HAIRS[i] = linHex(hairs[i]);
  for (int i = 0; i < 7; i++) SCARVES[i] = linHex(scarves[i]);
  for (int i = 0; i < 12; i++) SHOPS[i] = linHex(parseHex(SHOPS_HEX[i]));
}

static void addBld(int side, float z0, float len, float h, int shop, int seed) {
  Bld b; b.side = side; b.z0 = z0; b.len = len; b.h = h; b.shop = shop;
  Rng r((uint32_t)seed);
  static uint32_t walls[4] = {0x0c1424, 0x111a2e, 0x281c26, 0x162036};
  b.wall = linHex(walls[seed % 4]); b.wallTop = mulC(b.wall, 0.62f);
  b.shopCol = SHOPS[shop];
  b.shopY0 = 0.35f; b.shopY1 = 2.9f;
  bool brick = r.next() < 0.28f;
  if (brick) { b.wall = linHex(0x281c26); b.wallTop = linHex(0x1a131b); }
  int floors = 8 + (int)(r.next() * 4);
  float yb = 3.9f, fh = (h - yb) / floors;
  float zA = z0 - 0.2f, zB = z0 - len + 0.2f, zLen = zA - zB;
  for (int f = 0; f < floors; f++) {
    for (int c = 0; c < 4; c++) {
      // 4 colunas ao longo de z; a coluna 0 é a mais distante da câmara (z mais negativo)
      float cz0 = zA - zLen * (c / 4.f) - zLen * 0.20f;
      float cz1 = zA - zLen * (c / 4.f) - zLen * 0.80f;
      // ordem z0>z1: janela [cz0 (mais perto), cz1 (mais longe)]
      float y0 = yb + f * fh + fh * 0.20f, y1 = yb + f * fh + fh * 0.82f;
      bool lit = r.next() < 0.44f;
      if (!lit) continue;
      bool cool = r.next() < 0.12f;
      Col col;
      if (cool) col = linHex(r.next() < 0.5f ? 0x9fe6f5 : 0xbfeffc);
      else { static uint32_t warm[4] = {0xffcf85, 0xffbe66, 0xffd9a2, 0xffb45a}; col = linHex(warm[(int)(r.next() * 4)]); }
      float dim = 0.55f + 0.4f * r.next();
      b.wins.push_back({y0, y1, cz0, cz1, mulC(col, dim)});
    }
  }
  BLDS.push_back(std::move(b));
}
static void addBldSign(Bld& b, const char* hex) { b.signCol = linHex(parseHex(hex)); }

// trajetórias dos carros (pré-simulação a 20 Hz, física de paragem no vermelho, igual ao filme)
static void simCar(Car& c, float s0) {
  const float dt = 0.05f; float s = s0, v = c.vmax; float sStop = c.dir > 0 ? 10.6f : 8.75f;
  for (int i = 0; i < 12002; i++) {
    float tt = i * dt; c.arr[i] = s * c.dir;
    float ph = fmodp(tt, (float)SIG_T); bool green = ph < SIG_GREEN;
    float d = sStop - s; float vt = c.vmax;
    if (!green && d > -0.2f) { float brake = (v * v) / (2 * 7.5f); if (d > brake - 0.6f) vt = 0; }
    if (vt > v) v = fminf(vt, v + 3.2f * dt); else v = fmaxf(vt, v - 7.5f * dt);
    s += v * dt; if (s > 34.f) s -= 158.f;
  }
}

static void initScene() {
  initPow(); initKeys(); initPalettes();
  // edifícios (mesmas listas de src/city.js)
  static const float R[14][4] = {{23, 9, 22, 0}, {14, 8, 16, 1}, {6, 7, 26, 2}, {-1, 8, 14, 3}, {-9, 5, 19, 4}, {-14, 13, 17, 11}, {-27, 10, 28, 5}, {-37, 9, 20, 6}, {-46, 12, 32, 7}, {-58, 10, 18, 8}, {-68, 11, 24, 9}, {-79, 10, 30, 10}, {-89, 12, 20, 2}, {-101, 14, 26, 0}};
  static const float L[13][4] = {{23, 10, 18, 5}, {13, 9, 27, 6}, {4, 8, 15, 4}, {-4, 10, 23, 8}, {-14, 9, 17, 9}, {-23, 11, 31, 10}, {-34, 9, 19, 0}, {-43, 10, 25, 1}, {-53, 12, 16, 2}, {-65, 10, 29, 3}, {-75, 11, 21, 4}, {-86, 12, 27, 5}, {-98, 16, 22, 6}};
  for (int i = 0; i < 14; i++) addBld(1, R[i][0], R[i][1], R[i][2], (int)R[i][3], 100 + i);
  for (int i = 0; i < 13; i++) addBld(-1, L[i][0], L[i][1], L[i][2], (int)L[i][3], 200 + i);
  // cor dos letreiros de cada edifício (índice de SHOPS)
  static const int shopOfR[14] = {0, 1, 2, 3, 4, 11, 5, 6, 7, 8, 9, 10, 2, 0};
  static const int shopOfL[13] = {5, 6, 4, 8, 9, 10, 0, 1, 2, 3, 4, 5, 6};
  for (int i = 0; i < 14; i++) BLDS[i].signCol = SHOPS[shopOfR[i]];
  for (int i = 0; i < 13; i++) BLDS[14 + i].signCol = SHOPS[shopOfL[i]];

  // letreiros verticais de néon (side, z, y, altura, cor)
  struct SR { int side; float z, y, h; const char* c; };
  static const SR sr[] = {
    {1, 3.2f, 7.4f, 2.82f, "#ff5f9e"}, {1, -11, 8.0f, 4.38f, "#37d5e9"}, {1, -33, 6.9f, 3.60f, "#ffd166"}, {1, -49, 7.8f, 3.60f, "#ffb347"}, {1, -70, 7.1f, 3.60f, "#ff5f9e"},
    {-1, -8, 7.6f, 5.10f, "#37d5e9"}, {-1, -26, 7.0f, 5.10f, "#ffb347"}, {-1, -44, 7.8f, 5.10f, "#b58cff"}, {-1, -62, 7.0f, 4.38f, "#ff5f9e"}, {-1, -84, 7.8f, 2.82f, "#5cf2b8"},
  };
  for (auto& s : sr) SIGNS.push_back({s.side, s.z, s.y, s.h, linHex(parseHex(s.c)), s.z * 0.7f + s.side});

  for (float z : {7.f, -7.f, -21.f, -35.f, -49.f, -63.f, -77.f, -91.f, -105.f}) LAMPZ.push_back(z);

  // carros
  uint32_t carCols[12] = {0xe0a43a, 0x22304e, 0x7a2230, 0xd8d2c4, 0x1f6f78, 0x2a2e38, 0xe0a43a, 0x3a4a6a, 0x8a2a4a, 0xc8c2b4, 0x1f5a6a, 0x33384a};
  for (int i = 0; i < 12; i++) {
    Car c; c.dir = i < 6 ? 1 : -1; c.vmax = 8.2f + (i % 3) * 0.9f; c.lane = c.dir > 0 ? -2.05f : 2.05f;
    float s0 = c.dir > 0 ? -120.f + i * 27.f + (i % 2) * 5.f : -20.f + (i - 6) * 27.f + (i % 2) * 4.f;
    c.col = linHex(carCols[i]); c.taxi = (i % 6 == 0); simCar(c, s0); CARS.push_back(c);
  }

  // pessoas (replica a criação de src/city.js)
  Rng rp(777);
  auto mkPerson = [&](int kind, uint32_t seed, bool withUmb) -> Person {
    Person p{}; p.kind = kind; p.hasUmb = withUmb; p.z0 = p.speed = p.ph0 = p.za = p.zb = p.p0 = 0; p.ry = 0; p.dir = 0; p.side = 0;
    Rng r(seed * 7919u + 13u);
    bool female = r.next() < 0.5f;
    p.skin = SKINS[(int)(r.next() * 8)];
    p.hair = HAIRS[(int)(r.next() * 11)];
    p.coat = COATS[(int)(r.next() * 16)];
    p.pants = PANTS[(int)(r.next() * 8)];
    r.next(); r.next(); r.next(); r.next(); // sapato, camisa, lábios, íris
    bool scarf = r.next() < 0.38f; if (scarf) r.next();
    r.next(); r.next(); // cabelo, comprimento do casaco
    p.umb = Col{0.8f, 0.8f, 0.78f};
    if (withUmb) p.umb = UMB[(int)(r.next() * 8)];
    p.scale = (female ? 0.94f : 0.985f) + r.next() * 0.05f;
    return p;
  };
  for (int i = 0; i < 40; i++) {
    int side = i % 2 == 0 ? -1 : 1; float dir = rp.next() < 0.5f ? 1.f : -1.f;
    Person p = mkPerson(0, 1000 + i * 17, rp.next() < 0.72f);
    float lane = 0.62f + rp.next() * 2.2f; p.side = side; p.dir = (int)dir; p.x = side * (4.25f + lane);
    p.speed = 1.05f + rp.next() * 0.55f; p.z0 = rp.next() * 138.f; p.ph0 = rp.next() * TAU;
    PEOPLE.push_back(p);
  }
  for (int i = 0; i < 10; i++) {
    int side = i % 2 == 0 ? -1 : 1; Person p = mkPerson(1, 2000 + i * 23, false);
    p.side = side; p.za = 5.45f + rp.next() * 0.95f; p.zb = 5.45f + rp.next() * 0.95f; p.p0 = rp.next() * 6.f; p.ph0 = rp.next() * TAU;
    PEOPLE.push_back(p);
  }
  static const float idleSpots[15][3] = {{5.25f, -16.4f, 1.5708f}, {5.55f, -17.3f, 1.5708f}, {5.25f, -18.2f, 1.5708f}, {5.6f, -19.0f, 1.5708f}, {5.3f, -19.9f, 1.5708f}, {5.65f, -20.8f, 1.5708f}, {5.3f, -21.7f, 1.5708f},
    {5.2f, -0.4f, 2.576f}, {6.0f, -0.2f, -2.513f}, {5.5f, 0.5f, 3.1416f}, {6.6f, 0.6f, -1.948f}, {6.3f, -2.6f, -0.7854f}, {-6.6f, -9.6f, 1.5708f}, {-6.2f, -10.4f, 1.5708f}, {-6.7f, -11.2f, 1.5708f}};
  for (int i = 0; i < 15; i++) {
    Person p = mkPerson(2, 3000 + i * 29, false); p.x = idleSpots[i][0]; p.z0 = idleSpots[i][1]; p.ry = idleSpots[i][2]; p.ph0 = rp.next() * TAU; PEOPLE.push_back(p);
  }
  { Person p = mkPerson(3, 4001, false); p.x = 5.75f; p.z0 = -1.5f; p.ry = 0.25f; p.ph0 = 0.7f; PEOPLE.push_back(p); }
}

// ───────────────────────────── câmara ─────────────────────────────
struct Cam { V3 pos, right, up, fwd; float focal, cx, cy; };
static void makeCam(Cam& c, float t, int W, int H) {
  float swx = sinf(t * 0.55f) * 0.05f, swy = sinf(t * 0.42f + 1.f) * 0.04f, swz = sinf(t * 0.33f) * 0.12f;
  c.pos = v3(swx, 2.9f + swy, 14.2f + swz); V3 tgt = v3(0.f, 2.3f + sinf(t * 0.4f) * 0.05f, -42.f);
  c.fwd = norm3(tgt - c.pos); c.right = norm3(cross3(c.fwd, v3(0, 1, 0))); c.up = cross3(c.right, c.fwd);
  c.focal = (H * 0.5f) / tanf(20.f * (float)M_PI / 180.f); c.cx = W * 0.5f; c.cy = H * 0.5f;
}
static inline bool project(const Cam& c, V3 p, float& sx, float& sy, float& depth) {
  V3 d = p - c.pos; float zc = dot3(d, c.fwd); if (zc < 0.12f) return false;
  float xc = dot3(d, c.right), yc = dot3(d, c.up); float iz = 1.f / zc;
  sx = c.cx + c.focal * xc * iz; sy = c.cy - c.focal * yc * iz; depth = zc; return true;
}
// recorta um quad contra o plano near e projeta (0..4 vértices) → devolve n e guarda cores interpoladas
static int clipQuad(const Cam& c, const V3 in[4], const Col cin[4], float ox[4], float oy[4], float oz[4], Col oc[4]) {
  V3 v[4]; Col cc[4]; float zc[4];
  for (int i = 0; i < 4; i++) { v[i] = in[i]; cc[i] = cin[i]; zc[i] = dot3(in[i] - c.pos, c.fwd); }
  // Sutherland–Hodgman contra o plano near (z_câmara >= 0.15)
  // implementação limpa (Sutherland–Hodgman) em arrays separados
  V3 pv[6]; Col pc[6]; float pz[6]; int k = 0;
  for (int i = 0; i < 4; i++) {
    int j = (i + 1) % 4; bool inI = zc[i] >= 0.15f, inJ = zc[j] >= 0.15f;
    if (inI) { pv[k] = v[i]; pc[k] = cc[i]; pz[k] = zc[i]; k++; }
    if (inI != inJ) {
      float tt = (0.15f - zc[i]) / (zc[j] - zc[i]);
      // interpolar em espaço de câmara usando pontos projetados linearmente (aprox. suficiente)
      V3 a = v[i] - c.pos, b = v[j] - c.pos; V3 q{a.x + (b.x - a.x) * tt, a.y + (b.y - a.y) * tt, a.z + (b.z - a.z) * tt};
      pv[k] = q + c.pos; pc[k] = lerpC(cc[i], cc[j], tt); pz[k] = 0.15f; k++;
    }
  }
  if (k > 4) k = 4;
  for (int i = 0; i < k; i++) {
    V3 d = pv[i] - c.pos; float iz = 1.f / pz[i];
    ox[i] = c.cx + c.focal * dot3(d, c.right) * iz; oy[i] = c.cy - c.focal * dot3(d, c.up) * iz; oz[i] = pz[i]; oc[i] = pc[i];
  }
  return k;
}

// ───────────────────────────── buffers + LUTs ─────────────────────────────
struct Frame {
  int W, H, Wb, Hb;
  std::vector<float> fb, zb, bloom, tmp;
  std::vector<uint8_t> out;
};
static float RAD_LUT[257], GAM_LUT[4097], ACE_LUT[8193];
static inline float acesFn(float x) { return clampf((x * (2.51f * x + 0.03f)) / (x * (2.43f * x + 0.59f) + 0.14f), 0.f, 1.f); }
static std::vector<float> STAR, SILWIN; // mapas estáticos (estrelas, pontinhos das janelas do skyline)

static void initLuts() {
  for (int i = 0; i <= 256; i++) { float d = i / 256.f; RAD_LUT[i] = powf(1.f - d, 2.4f); }
  for (int i = 0; i <= 4096; i++) GAM_LUT[i] = powf(i / 4096.f, 1.f / 2.2f);
  for (int i = 0; i <= 8192; i++) ACE_LUT[i] = powf(acesFn((i / 512.f) * 1.05f), 1.f / 2.2f) * 255.f;
}
static void initFrame(Frame& F, int W, int H) {
  F.W = W; F.H = H; F.Wb = std::max(1, W / 4); F.Hb = std::max(1, H / 4);
  F.fb.assign((size_t)W * H * 3, 0.f); F.zb.assign((size_t)W * H, 1e9f);
  F.bloom.assign((size_t)F.Wb * F.Hb * 3, 0.f); F.tmp.assign((size_t)F.Wb * F.Hb * 3, 0.f);
  F.out.assign((size_t)W * H * 3, 0);
  if ((int)STAR.size() != W * H) {
    STAR.assign((size_t)W * H, 0.f); SILWIN.assign((size_t)W * H, 0.f);
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      size_t i = (size_t)y * W + x;
      if (hashf((uint32_t)(x * 73856093u) ^ (uint32_t)(y * 19349663u)) > 0.9974f) STAR[i] = 0.35f + 0.65f * hashf((uint32_t)(x * 83492791u + y));
      if (hashf((uint32_t)(x * 7 + y * 131)) > 0.985f) SILWIN[i] = 1.f;
    }
  }
}

// ───────────────────────────── comandos do frame ─────────────────────────────
struct Cmds { std::vector<Tri> tris; std::vector<Spr> sprs; std::vector<Streak> streaks; };

static inline void pushTri(Cmds& cm, float x0, float y0, float z0, Col c0, float x1, float y1, float z1, Col c1, float x2, float y2, float z2, Col c2) {
  Tri T; T.x[0] = x0; T.y[0] = y0; T.z[0] = z0; T.r[0] = c0.r; T.g[0] = c0.g; T.b[0] = c0.b;
  T.x[1] = x1; T.y[1] = y1; T.z[1] = z1; T.r[1] = c1.r; T.g[1] = c1.g; T.b[1] = c1.b;
  T.x[2] = x2; T.y[2] = y2; T.z[2] = z2; T.r[2] = c2.r; T.g[2] = c2.g; T.b[2] = c2.b;
  cm.tris.push_back(T);
}
static inline void pushQuad2D(Cmds& cm, float x0, float y0, float x1, float y1, float x2, float y2, float x3, float y3, float z, Col c) {
  pushTri(cm, x0, y0, z, c, x1, y1, z, c, x2, y2, z, c);
  pushTri(cm, x0, y0, z, c, x2, y2, z, c, x3, y3, z, c);
}
static inline void pushQuad3D(Cmds& cm, const Cam& cam, const V3 p[4], const Col c[4]) {
  float ox[4], oy[4], oz[4]; Col oc[4]; int k = clipQuad(cam, p, c, ox, oy, oz, oc);
  for (int i = 1; i + 1 < k; i++) pushTri(cm, ox[0], oy[0], oz[0], oc[0], ox[i], oy[i], oz[i], oc[i], ox[i + 1], oy[i + 1], oz[i + 1], oc[i + 1]);
}
static inline void pushDisc(Cmds& cm, float cx, float cy, float r, float z, Col c, int seg = 6) {
  for (int i = 0; i < seg; i++) {
    float a0 = (float)i / seg * TAU, a1 = (float)(i + 1) / seg * TAU;
    pushTri(cm, cx, cy, z, c, cx + r * cosf(a0), cy + r * sinf(a0), z, c, cx + r * cosf(a1), cy + r * sinf(a1), z, c);
  }
}
static inline void pushSprite(Cmds& cm, const Cam& cam, V3 wp, float worldR, Col c, float a, float aspectY = 1.f) {
  float sx, sy, dz; if (!project(cam, wp, sx, sy, dz)) return;
  float rpx = cam.focal * worldR / dz; if (rpx < 0.6f) return;
  float ry = rpx * aspectY; Spr s{sx, sy, rpx, ry, 1.f / rpx, 1.f / ry, c.r * a, c.g * a, c.b * a, a}; cm.sprs.push_back(s);
}

// ───────────────────────────── rasterização ─────────────────────────────
static inline void rasterTri(Frame& F, const Tri& T, int ya, int yb) {
  const float x0 = T.x[0], y0 = T.y[0], x1 = T.x[1], y1 = T.y[1], x2 = T.x[2], y2 = T.y[2];
  float minx = fminf(x0, fminf(x1, x2)), maxx = fmaxf(x0, fmaxf(x1, x2));
  float miny = fminf(y0, fminf(y1, y2)), maxy = fmaxf(y0, fmaxf(y1, y2));
  if (maxy < ya || miny >= yb) return;
  int ix0 = std::max(0, (int)floorf(minx)), ix1 = std::min(F.W - 1, (int)ceilf(maxx));
  int iy0 = std::max(ya, (int)floorf(miny)), iy1 = std::min(yb - 1, (int)ceilf(maxy));
  if (ix0 > ix1 || iy0 > iy1) return;
  float area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (fabsf(area) < 1e-7f) return;
  float inv = 1.f / area;
  if (gProf) gStat[0]++;
  if (maxx - minx < 1.0f && maxy - miny < 1.0f) { // DSA: triângulo sub-pixel → 1 amostra no centróide
    if (gProf) gStat[6]++;
    int ix = (int)floorf((x0 + x1 + x2) * (1.f / 3.f)), iy = (int)floorf((y0 + y1 + y2) * (1.f / 3.f));
    if (ix < 0 || ix >= F.W || iy < ya || iy >= yb) return;
    float px = ix + 0.5f, py = iy + 0.5f;
    float w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * inv;
    float w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * inv;
    float w2 = 1.f - w0 - w1;
    if (w0 >= 0.f && w1 >= 0.f && w2 >= 0.f) {
      float z = w0 * T.z[0] + w1 * T.z[1] + w2 * T.z[2];
      float* zrow = F.zb.data() + (size_t)iy * F.W;
      if (z < zrow[ix]) {
        zrow[ix] = z; float* row = F.fb.data() + ((size_t)iy * F.W + ix) * 3;
        row[0] = w0 * T.r[0] + w1 * T.r[1] + w2 * T.r[2]; row[1] = w0 * T.g[0] + w1 * T.g[1] + w2 * T.g[2]; row[2] = w0 * T.b[0] + w1 * T.b[1] + w2 * T.b[2];
      }
    }
    return;
  }
  float dw0dx = (y1 - y2) * inv, dw0dy = (x2 - x1) * inv;
  float dw1dx = (y2 - y0) * inv, dw1dy = (x0 - x2) * inv;
  float dw2dx = (y0 - y1) * inv, dw2dy = (x1 - x0) * inv;
  float px0 = ix0 + 0.5f, py0 = iy0 + 0.5f;
  auto edge = [](float ax, float ay, float bx, float by, float px, float py) { return (bx - ax) * (py - ay) - (by - ay) * (px - ax); };
  float w0r = edge(x1, y1, x2, y2, px0, py0) * inv, w1r = edge(x2, y2, x0, y0, px0, py0) * inv, w2r = edge(x0, y0, x1, y1, px0, py0) * inv;
  const float z0 = T.z[0], z1 = T.z[1], z2 = T.z[2];
  float* fb = F.fb.data(); float* zb = F.zb.data();
  const bool flat = (T.r[0] == T.r[1] && T.r[1] == T.r[2] && T.g[0] == T.g[1] && T.g[1] == T.g[2] && T.b[0] == T.b[1] && T.b[1] == T.b[2]);
  // Loops branchless: loads/stores incondicionais + selects → o auto-vectorizer gera NEON.
  if (flat) { // fast-path de cor constante (janelas, pessoas, marcas, discos)
    const float cr = T.r[0], cg = T.g[0], cb = T.b[0];
    for (int y = iy0; y <= iy1; y++) {
      float w0 = w0r, w1 = w1r, w2 = w2r;
      float* row = fb + (size_t)y * F.W * 3; float* zrow = zb + (size_t)y * F.W;
      for (int x = ix0; x <= ix1; x++) {
        float z = w0 * z0 + w1 * z1 + w2 * z2;
        bool ok = (w0 >= 0.f) & (w1 >= 0.f) & (w2 >= 0.f) & (z < zrow[x]);
        if (gProf) { gStat[2]++; gStat[3] += ok; }
        zrow[x] = ok ? z : zrow[x];
        row[x * 3] = ok ? cr : row[x * 3];
        row[x * 3 + 1] = ok ? cg : row[x * 3 + 1];
        row[x * 3 + 2] = ok ? cb : row[x * 3 + 2];
        w0 += dw0dx; w1 += dw1dx; w2 += dw2dx;
      }
      w0r += dw0dy; w1r += dw1dy; w2r += dw2dy;
    }
    return;
  }
  for (int y = iy0; y <= iy1; y++) {
    float w0 = w0r, w1 = w1r, w2 = w2r;
    float* row = fb + (size_t)y * F.W * 3; float* zrow = zb + (size_t)y * F.W;
    for (int x = ix0; x <= ix1; x++) {
      float z = w0 * z0 + w1 * z1 + w2 * z2;
      bool ok = (w0 >= 0.f) & (w1 >= 0.f) & (w2 >= 0.f) & (z < zrow[x]);
      if (gProf) { gStat[4]++; gStat[5] += ok; }
      float cr = w0 * T.r[0] + w1 * T.r[1] + w2 * T.r[2];
      float cg = w0 * T.g[0] + w1 * T.g[1] + w2 * T.g[2];
      float cb = w0 * T.b[0] + w1 * T.b[1] + w2 * T.b[2];
      zrow[x] = ok ? z : zrow[x];
      row[x * 3] = ok ? cr : row[x * 3];
      row[x * 3 + 1] = ok ? cg : row[x * 3 + 1];
      row[x * 3 + 2] = ok ? cb : row[x * 3 + 2];
      w0 += dw0dx; w1 += dw1dx; w2 += dw2dx;
    }
    w0r += dw0dy; w1r += dw1dy; w2r += dw2dy;
  }
}

static inline void addSprite(Frame& F, const Spr& s, int ya, int yb) {
  int ix0 = std::max(0, (int)floorf(s.cx - s.rx)), ix1 = std::min(F.W - 1, (int)ceilf(s.cx + s.rx));
  int iy0 = std::max(ya, (int)floorf(s.cy - s.ry)), iy1 = std::min(yb - 1, (int)ceilf(s.cy + s.ry));
  if (ix0 > ix1 || iy0 > iy1) return;
  const float irx = s.irx, iry = s.iry; float* fb = F.fb.data();
  for (int y = iy0; y <= iy1; y++) {
    float dy = (y + 0.5f - s.cy) * iry; float dy2 = dy * dy; if (dy2 >= 1.f) continue;
    float* row = fb + (size_t)y * F.W * 3;
    for (int x = ix0; x <= ix1; x++) {
      float dx = (x + 0.5f - s.cx) * irx; float d2 = dx * dx + dy2; if (d2 >= 1.f) continue;
      float a = RAD_LUT[(int)(d2 * 256.f)]; // cor já vem pré-multiplicada por alpha
      row[x * 3] += s.r * a; row[x * 3 + 1] += s.g * a; row[x * 3 + 2] += s.b * a;
    }
  }
}
static inline void addStreak(Frame& F, const Streak& s, int ya, int yb) {
  int half = (int)roundf(s.w * 0.5f); if (half < 0) half = 0;
  int ix = (int)s.cx, iy0 = std::max(ya, (int)(s.cy - s.len * 0.5f)), iy1 = std::min(yb - 1, (int)(s.cy + s.len * 0.5f));
  float* fb = F.fb.data();
  for (int y = iy0; y <= iy1; y++) {
    float t = 1.f - fabsf((y - s.cy) * 2.f / s.len); float a = s.a * t * t;
    float* row = fb + (size_t)y * F.W * 3;
    for (int dx = -half; dx <= half; dx++) {
      int x = ix + dx; if (x < 0 || x >= F.W) continue;
      float aa = a * (half > 0 ? 1.f - fabsf((float)dx) / (half + 1.f) : 1.f);
      row[x * 3] += s.r * aa; row[x * 3 + 1] += s.g * aa; row[x * 3 + 2] += s.b * aa;
    }
  }
}

// ───────────────────────────── contexto por frame ─────────────────────────────
struct Ctx {
  Frame* F; Pool* pool; const Cmds* cm; const State* st; float horizonY; float glowR, glowG, glowB;
  float t; float silTop[2048]; Col silCol[2048];
  std::vector<uint32_t> triOrder, sprOrder; int triStart[65], sprStart[65];
};
// DSA — Counting sort / bucket por banda (interval stabbing): cada primitiva entra em todas as
// bandas cujo intervalo de linhas [ya, yb) intersecta a sua bounding box em y.
static inline int bandOfRow(float y, int H, int T) {
  int r = (int)floorf(y); if (r < 0) r = 0; if (r > H - 1) r = H - 1;
  return (int)(((long long)(r + 1) * T - 1) / H);
}
static void buildBuckets(Ctx& C) {
  const int T = C.pool->T, H = C.F->H;
  const std::vector<Tri>& tris = C.cm->tris; const std::vector<Spr>& sprs = C.cm->sprs;
  int cnt[64] = {0}, pos[64];
  for (const Tri& t : tris) {
    float ymin = fminf(t.y[0], fminf(t.y[1], t.y[2])), ymax = fmaxf(t.y[0], fmaxf(t.y[1], t.y[2]));
    if (ymax < 0.f || ymin >= (float)H) continue;
    int b0 = bandOfRow(ymin, H, T), b1 = bandOfRow(ymax, H, T);
    for (int b = b0; b <= b1; b++) cnt[b]++;
  }
  int acc = 0; for (int b = 0; b < T; b++) { C.triStart[b] = acc; pos[b] = acc; acc += cnt[b]; } C.triStart[T] = acc;
  C.triOrder.resize(acc); // tamanho = total de pares (primitiva, banda), não o nº de primitivas
  for (size_t i = 0; i < tris.size(); i++) {
    const Tri& t = tris[i]; float ymin = fminf(t.y[0], fminf(t.y[1], t.y[2])), ymax = fmaxf(t.y[0], fmaxf(t.y[1], t.y[2]));
    if (ymax < 0.f || ymin >= (float)H) continue;
    int b0 = bandOfRow(ymin, H, T), b1 = bandOfRow(ymax, H, T);
    for (int b = b0; b <= b1; b++) C.triOrder[pos[b]++] = (uint32_t)i;
  }
  memset(cnt, 0, sizeof(cnt));
  for (const Spr& s : sprs) {
    float ymin = s.cy - s.ry, ymax = s.cy + s.ry; if (ymax < 0.f || ymin >= (float)H) continue;
    int b0 = bandOfRow(ymin, H, T), b1 = bandOfRow(ymax, H, T);
    for (int b = b0; b <= b1; b++) cnt[b]++;
  }
  acc = 0; for (int b = 0; b < T; b++) { C.sprStart[b] = acc; pos[b] = acc; acc += cnt[b]; } C.sprStart[T] = acc;
  C.sprOrder.resize(acc);
  for (size_t i = 0; i < sprs.size(); i++) {
    const Spr& s = sprs[i]; float ymin = s.cy - s.ry, ymax = s.cy + s.ry; if (ymax < 0.f || ymin >= (float)H) continue;
    int b0 = bandOfRow(ymin, H, T), b1 = bandOfRow(ymax, H, T);
    for (int b = b0; b <= b1; b++) C.sprOrder[pos[b]++] = (uint32_t)i;
  }
}

static void workerDrawBand(void* vc, int id) {
  Ctx* C = (Ctx*)vc; Frame& F = *C->F; int T = C->pool->T;
  int ya = (int)((long long)F.H * id / T), yb = (int)((long long)F.H * (id + 1) / T);
  if (ya >= yb) return;
  const State& st = *C->st; float* fb = F.fb.data(); float* zb = F.zb.data();
  double q0 = gProf ? nowS() : 0;
  // 1) céu + skyline + estrelas
  const float hor = C->horizonY; const int W = F.W;
  for (int y = ya; y < yb; y++) {
    float* row = fb + (size_t)y * W * 3; float* zrow = zb + (size_t)y * W;
    if (y < hor) {
      float f = (hor - y) / hor; float k1 = smoothstepf(0.f, 0.42f, f), k2 = smoothstepf(0.42f, 0.95f, f);
      Col sky = lerpC(lerpC(st.hor, st.mid, k1), st.top, k2);
      float dy = (y + 0.5f - hor);
      for (int x = 0; x < W; x++) {
        Col c = sky;
        float dx = (x + 0.5f - W * 0.5f) / (W * 0.95f); float d2 = dx * dx + (dy / (F.H * 0.16f)) * (dy / (F.H * 0.16f));
        if (d2 < 1.f) { float g = RAD_LUT[(int)(d2 * 256.f)] * 0.85f; c.r += C->glowR * g; c.g += C->glowG * g; c.b += C->glowB * g; }
        if (st.stars > 0.02f) { float sv = STAR[(size_t)y * W + x]; if (sv > 0.f) { float s = st.stars * sv; c.r += 0.7f * s; c.g += 0.8f * s; c.b += 1.0f * s; } }
        // skyline distante (cor por coluna + pontinhos estáticos)
        int xc = std::min(x, 2047);
        if (y > C->silTop[xc]) {
          Col sc = C->silCol[xc];
          float wdot = SILWIN[(size_t)y * W + x];
          if (wdot > 0.f) { sc.r += 0.54f * st.win * wdot; sc.g += 0.3f * st.win * wdot; sc.b += 0.075f * st.win * wdot; }
          c = sc;
        }
        row[x * 3] = c.r; row[x * 3 + 1] = c.g; row[x * 3 + 2] = c.b; zrow[x] = 1e9f;
      }
    } else {
      for (int x = 0; x < W; x++) { row[x * 3] = st.fog.r; row[x * 3 + 1] = st.fog.g; row[x * 3 + 2] = st.fog.b; zrow[x] = 1e9f; }
    }
  }
  double q1 = gProf ? nowS() : 0;
  // 2) geometria (z-buffer): só as primitivas que intersectam a banda desta thread (bucket sort)
  const Tri* tris = C->cm->tris.data();
  for (int k = C->triStart[id]; k < C->triStart[id + 1]; k++) rasterTri(F, tris[C->triOrder[k]], ya, yb);
  double q2 = gProf ? nowS() : 0;
  // 3) sprites aditivos e chuva (sem z-test): idem, lista por banda
  const Spr* sprs = C->cm->sprs.data();
  for (int k = C->sprStart[id]; k < C->sprStart[id + 1]; k++) addSprite(F, sprs[C->sprOrder[k]], ya, yb);
  for (const Streak& s : C->cm->streaks) addStreak(F, s, ya, yb);
  if (gProf) { double q3 = nowS(); gPart[0] += q1 - q0; gPart[1] += q2 - q1; gPart[2] += q3 - q2; }
}

// bloom: bright-pass + downsample para 1/4
static inline void brightPass(Ctx* C, int id) {
  Frame& F = *C->F; int T = C->pool->T; int ya = (int)((long long)F.Hb * id / T), yb = (int)((long long)F.Hb * (id + 1) / T);
  const float thr = 0.70f; const int W = F.W, Wb = F.Wb;
  for (int by = ya; by < yb; by++) {
    for (int bx = 0; bx < Wb; bx++) {
      float r = 0, g = 0, b = 0; int cnt = 0;
      for (int dy = 0; dy < 4; dy++) { int y = by * 4 + dy; if (y >= F.H) break; const float* row = &F.fb[((size_t)y * W + bx * 4) * 3]; for (int dx = 0; dx < 4; dx++) { if (bx * 4 + dx >= W) break; r += row[dx * 3]; g += row[dx * 3 + 1]; b += row[dx * 3 + 2]; cnt++; } }
      r /= cnt; g /= cnt; b /= cnt; float lum = fmaxf(r, fmaxf(g, b)); float k = lum > thr ? (1.f - thr / lum) : 0.f;
      size_t o = ((size_t)by * Wb + bx) * 3; F.bloom[o] = r * k; F.bloom[o + 1] = g * k; F.bloom[o + 2] = b * k;
    }
  }
}
// blur separável 7-tap gaussiano (horizontal: src→tmp; vertical: tmp→bloom)
static inline void blurH(Ctx* C, int id) {
  Frame& F = *C->F; int T = C->pool->T; int ya = (int)((long long)F.Hb * id / T), yb = (int)((long long)F.Hb * (id + 1) / T); int Wb = F.Wb;
  static const float w[3] = {0.28f, 0.22f, 0.09f};
  for (int y = ya; y < yb; y++) for (int x = 0; x < Wb; x++) {
    float r = F.bloom[((size_t)y * Wb + x) * 3] * 0.3f, g = F.bloom[((size_t)y * Wb + x) * 3 + 1] * 0.3f, b = F.bloom[((size_t)y * Wb + x) * 3 + 2] * 0.3f;
    for (int d = 1; d <= 3; d++) { int xa = std::max(0, x - d), xb = std::min(Wb - 1, x + d); float ww = w[d - 1]; const float* a = &F.bloom[((size_t)y * Wb + xa) * 3]; const float* c = &F.bloom[((size_t)y * Wb + xb) * 3]; r += (a[0] + c[0]) * ww; g += (a[1] + c[1]) * ww; b += (a[2] + c[2]) * ww; }
    float* o = &F.tmp[((size_t)y * Wb + x) * 3]; o[0] = r; o[1] = g; o[2] = b;
  }
}
static inline void blurV(Ctx* C, int id) {
  Frame& F = *C->F; int T = C->pool->T; int ya = (int)((long long)F.Hb * id / T), yb = (int)((long long)F.Hb * (id + 1) / T); int Wb = F.Wb, Hb = F.Hb;
  static const float w[3] = {0.28f, 0.22f, 0.09f};
  for (int y = ya; y < yb; y++) for (int x = 0; x < Wb; x++) {
    const float* m = &F.tmp[((size_t)y * Wb + x) * 3]; float r = m[0] * 0.3f, g = m[1] * 0.3f, b = m[2] * 0.3f;
    for (int d = 1; d <= 3; d++) { int ya2 = std::max(0, y - d), yb2 = std::min(Hb - 1, y + d); float ww = w[d - 1]; const float* a = &F.tmp[((size_t)ya2 * Wb + x) * 3]; const float* c = &F.tmp[((size_t)yb2 * Wb + x) * 3]; r += (a[0] + c[0]) * ww; g += (a[1] + c[1]) * ww; b += (a[2] + c[2]) * ww; }
    float* o = &F.bloom[((size_t)y * Wb + x) * 3]; o[0] = r; o[1] = g; o[2] = b;
  }
}
// tonemap ACES + gamma + vinheta + bloom (upsample bilinear) → out RGB8
static inline void tonemap(Ctx* C, int id) {
  Frame& F = *C->F; int T = C->pool->T; int ya = (int)((long long)F.H * id / T), yb = (int)((long long)F.H * (id + 1) / T);
  const int W = F.W, Wb = F.Wb, Hb = F.Hb; const float bs = 0.3f;
  const float vk = 0.22f;
  for (int y = ya; y < yb; y++) {
    float fy = (y / 4.f) - 0.5f; int by0 = std::max(0, std::min(Hb - 1, (int)floorf(fy))), by1 = std::min(Hb - 1, by0 + 1); float ty = clampf(fy - by0, 0.f, 1.f);
    for (int x = 0; x < W; x++) {
      size_t i = ((size_t)y * W + x) * 3;
      float r = F.fb[i], g = F.fb[i + 1], b = F.fb[i + 2];
      float fx = (x / 4.f) - 0.5f; int bx0 = std::max(0, std::min(Wb - 1, (int)floorf(fx))), bx1 = std::min(Wb - 1, bx0 + 1); float tx = clampf(fx - bx0, 0.f, 1.f);
      const float* a = &F.bloom[((size_t)by0 * Wb + bx0) * 3]; const float* c = &F.bloom[((size_t)by0 * Wb + bx1) * 3];
      const float* d = &F.bloom[((size_t)by1 * Wb + bx0) * 3]; const float* e = &F.bloom[((size_t)by1 * Wb + bx1) * 3];
      float br = lerpf(lerpf(a[0], c[0], tx), lerpf(d[0], e[0], tx), ty);
      float bg = lerpf(lerpf(a[1], c[1], tx), lerpf(d[1], e[1], tx), ty);
      float bb = lerpf(lerpf(a[2], c[2], tx), lerpf(d[2], e[2], tx), ty);
      // vinheta
      float dx = (x + 0.5f) / W * 2.f - 1.f, dy = (y + 0.5f) / F.H * 2.f - 1.f; float vg = 1.f - vk * (dx * dx * 0.75f + dy * dy * 0.45f);
      r = (r + br * bs) * vg; g = (g + bg * bs) * vg; b = (b + bb * bs) * vg;
      int ir = (int)(r * 512.f), ig = (int)(g * 512.f), ib = (int)(b * 512.f);
      F.out[i] = (uint8_t)ACE_LUT[ir > 8192 ? 8192 : ir];
      F.out[i + 1] = (uint8_t)ACE_LUT[ig > 8192 ? 8192 : ig];
      F.out[i + 2] = (uint8_t)ACE_LUT[ib > 8192 ? 8192 : ib];
    }
  }
}

// ───────────────────────────── construção dos comandos do frame ─────────────────────────────
static inline Col fogged(Col c, float depth, const State& st) { float f = clampf((depth - 26.f) / 96.f, 0.f, 1.f); return lerpC(c, st.fog, f * 0.92f); }

static void buildFrame(Ctx& C, Cmds& cm, Frame& F, const Cam& cam, const State& st, float t) {
  cm.tris.clear(); cm.sprs.clear(); cm.streaks.clear();
  C.F = &F; C.cm = &cm; C.st = &st; C.t = t;
  { float sx, sy, dz; project(cam, v3(0, 0, -4000.f), sx, sy, dz); C.horizonY = sy; }
  C.glowR = st.hor.r * 0.9f; C.glowG = st.hor.g * 0.85f; C.glowB = st.hor.b * 0.8f;
  // skyline: altura por coluna (pré-calculada em blocos, espelhada em W)
  for (int x = 0; x < std::min(F.W, 2048); x++) {
    float bx = floorf((x + 0.5f) / F.W * 46.f); float bh = 0.015f + 0.085f * powf(hashf((uint32_t)(bx * 131 + 7)), 1.5f); C.silTop[x] = C.horizonY - bh * F.H;
    float dark = 0.55f + 0.35f * hashf((uint32_t)((int)(x / 3) * 31 + 7));
    C.silCol[x] = {0.012f + st.fog.r * 0.25f * dark, 0.016f + st.fog.g * 0.25f * dark, 0.035f + st.fog.b * 0.4f * dark};
  }
  if (F.W > 2048) for (int x = 2048; x < F.W; x++) { C.silTop[x] = C.silTop[x - 2048]; C.silCol[x] = C.silCol[x - 2048]; }

  const int W = F.W, H = F.H;

  // ── edifícios (fachadas interiores em x = ±8.4) ──
  for (const Bld& b : BLDS) {
    float x = b.side * 8.4f; float zN = b.z0, zF = b.z0 - b.len; // zN mais perto da câmara
    if (zN < cam.pos.z - 0.5f) zN = std::min(zN, cam.pos.z + 1.f);
    if (zF > cam.pos.z) continue;
    const int NZ = 4;
    for (int kz = 0; kz < NZ; kz++) { // tiras planas: cor já com névoa (fast-path flat, sem Gouraud)
      float za = zN + (zF - zN) * (kz / (float)NZ), zb = zN + (zF - zN) * ((kz + 1) / (float)NZ);
      float dmid = cam.pos.z - (za + zb) * 0.5f;
      Col cb = fogged(b.wall, dmid, st), ct = fogged(b.wallTop, dmid, st);
      float ym = b.h * 0.55f;
      V3 q0[4] = {v3(x, 0, za), v3(x, 0, zb), v3(x, ym, zb), v3(x, ym, za)}; Col cc0[4] = {cb, cb, cb, cb}; pushQuad3D(cm, cam, q0, cc0);
      V3 q1[4] = {v3(x, ym, za), v3(x, ym, zb), v3(x, b.h, zb), v3(x, b.h, za)}; Col cc1[4] = {ct, ct, ct, ct}; pushQuad3D(cm, cam, q1, cc1);
    }
    float xw = b.side * 8.37f;
    // janelas acesas
    for (const Win& w : b.wins) {
      V3 q[4] = {v3(xw, w.y0, w.z0), v3(xw, w.y0, w.z1), v3(xw, w.y1, w.z1), v3(xw, w.y1, w.z0)};
      Col wc = mulC(w.c, 0.25f + st.win * 0.95f); Col wf = fogged(wc, cam.pos.z - (w.z0 + w.z1) * 0.5f, st);
      Col cc[4] = {wf, wf, wf, wf}; pushQuad3D(cm, cam, q, cc);
    }
    // montra iluminada (rés-do-chão) e tabuleta
    float sc = st.win * 0.72f + 0.12f;
    V3 q1[4] = {v3(xw, b.shopY0, b.z0 - 1.2f), v3(xw, b.shopY0, b.z0 - b.len + 1.2f), v3(xw, b.shopY1, b.z0 - b.len + 1.2f), v3(xw, b.shopY1, b.z0 - 1.2f)};
    Col sCol = mulC(b.shopCol, sc * 0.85f); Col sFog = fogged(sCol, cam.pos.z - b.z0 + b.len * 0.5f, st);
    Col sc4[4] = {sFog, sFog, sFog, sFog}; pushQuad3D(cm, cam, q1, sc4);
    V3 q2[4] = {v3(xw, 3.05f, b.z0 - 1.4f), v3(xw, 3.05f, b.z0 - b.len + 1.4f), v3(xw, 3.55f, b.z0 - b.len + 1.4f), v3(xw, 3.55f, b.z0 - 1.4f)};
    Col nCol = mulC(b.signCol, (0.5f + 0.6f * st.neon) * 1.1f); Col nFog = fogged(nCol, cam.pos.z - b.z0 + b.len * 0.5f, st);
    Col nc4[4] = {nFog, nFog, nFog, nFog}; pushQuad3D(cm, cam, q2, nc4);
    // halo do letreiro/néon da loja
    float zc = b.z0 - b.len * 0.5f;
    if (b.z0 - b.len * 0.5f < cam.pos.z - 3.f) pushSprite(cm, cam, v3(b.side * 8.0f, 3.3f, zc), 1.3f, b.signCol, 0.16f * st.neon);
  }
  // ── marquise do cinema (edifício RIGHT idx 5: z0=-14, len=13, h=17) + halo + poça de luz ──
  {
    Col gold = linHex(0xffc35a); float fl = 0.92f + 0.08f * sinf(t * 5.1f);
    V3 q[4] = {v3(8.34f, 5.45f, -15.2f), v3(8.34f, 5.45f, -24.8f), v3(8.34f, 7.75f, -24.8f), v3(8.34f, 7.75f, -15.2f)};
    Col gc = mulC(gold, (0.35f + 1.5f * st.neon) * fl); Col c4[4] = {gc, gc, gc, gc}; pushQuad3D(cm, cam, q, c4);
    pushSprite(cm, cam, v3(8.1f, 6.6f, -20.f), 2.6f, linHex(0xffb455), 0.3f * st.neon * fl);
    pushSprite(cm, cam, v3(6.6f, 0.2f, -20.f), 3.6f, linHex(0xffb056), 0.13f * st.neon, 0.5f);
  }
  // ── letreiros verticais de néon ──
  for (const Sign& s : SIGNS) {
    float fl = 0.82f + 0.18f * sinf(t * 6.3f + s.ph) * sinf(t * 2.1f + s.ph * 1.7f) + 0.06f * sinf(t * 17.f + s.ph * 3.1f);
    float x0 = s.side * 7.54f, x1 = s.side * 8.36f;
    V3 q[4] = {v3(x0, s.y - s.h * 0.5f, s.z), v3(x1, s.y - s.h * 0.5f, s.z), v3(x1, s.y + s.h * 0.5f, s.z), v3(x0, s.y + s.h * 0.5f, s.z)};
    Col nc = mulC(s.c, (0.5f + 1.05f * st.neon) * fl); Col c4[4] = {nc, nc, nc, nc}; pushQuad3D(cm, cam, q, c4);
    pushSprite(cm, cam, v3(s.side * 7.9f, s.y, s.z), s.h * 0.9f, s.c, 0.2f * st.neon * fl);
  }

  // ── estrada, passeios, lancis ──
  {
    float zN = cam.pos.z - 0.3f, zF = -118.f;
    const int NZ = 8;
    Col road = linHex(0x0a0f1b), sw = linHex(0x1a2233), curb = linHex(0x39445c);
    for (int s = -1; s <= 1; s += 2) {
      for (int kz = 0; kz < NZ; kz++) { // tiras planas com névoa pré-calculada
        float za = zN + (zF - zN) * (kz / (float)NZ), zb = zN + (zF - zN) * ((kz + 1) / (float)NZ);
        float dmid = cam.pos.z - (za + zb) * 0.5f; float kd = kz / (float)(NZ - 1);
        Col cr = fogged(mulC(road, 0.9f + 0.2f * kd), dmid, st);
        V3 q[4] = {v3(-4, 0, za), v3(4, 0, za), v3(4, 0, zb), v3(-4, 0, zb)}; Col c[4] = {cr, cr, cr, cr}; pushQuad3D(cm, cam, q, c);
        Col cs = fogged(mulC(sw, 0.9f + 0.1f * kd), dmid, st);
        V3 q2[4] = {v3(s * 4.0f, 0.14f, za), v3(s * 8.4f, 0.14f, za), v3(s * 8.4f, 0.14f, zb), v3(s * 4.0f, 0.14f, zb)}; Col c2[4] = {cs, cs, cs, cs}; pushQuad3D(cm, cam, q2, c2);
        Col cc = fogged(curb, dmid, st);
        V3 q3[4] = {v3(s * 4.0f, 0.0f, za), v3(s * 4.0f, 0.18f, za), v3(s * 4.0f, 0.18f, zb), v3(s * 4.0f, 0.0f, zb)}; Col c3[4] = {cc, cc, cc, cc}; pushQuad3D(cm, cam, q3, c3);
      }
    }
    // passadeira (8 faixas), linha de stop, tracejado
    Col zebra = mulC(linHex(0xd6dce2), 0.55f + 0.25f * st.wet * 0.5f);
    for (int i = 0; i < 8; i++) {
      float xa = -4.f + i * 1.0f + 0.18f, xb = xa + 0.56f;
      V3 qz[4] = {v3(xa, 0.012f, 7.8f), v3(xb, 0.012f, 7.8f), v3(xb, 0.012f, 5.0f), v3(xa, 0.012f, 5.0f)};
      Col cz = fogged(zebra, 8.f, st); Col c4z[4] = {cz, cz, cz, cz}; pushQuad3D(cm, cam, qz, c4z);
    }
    {
      V3 qs[4] = {v3(-3.9f, 0.012f, 9.06f), v3(3.9f, 0.012f, 9.06f), v3(3.9f, 0.012f, 8.74f), v3(-3.9f, 0.012f, 8.74f)};
      Col cs = fogged(mulC(linHex(0xc9ccd2), 0.6f), 7.f, st); Col c4s[4] = {cs, cs, cs, cs}; pushQuad3D(cm, cam, qs, c4s);
    }
    Col dash = mulC(linHex(0xc9a24a), 0.75f);
    for (int k = 0; k < 34; k++) {
      float z = 10.5f - k * 4.2f; if (z > cam.pos.z - 0.5f) continue;
      V3 qd[4] = {v3(-0.065f, 0.013f, z), v3(0.065f, 0.013f, z), v3(0.065f, 0.013f, z - 2.0f), v3(-0.065f, 0.013f, z - 2.0f)};
      Col cd = fogged(dash, cam.pos.z - z, st); Col c4d[4] = {cd, cd, cd, cd}; pushQuad3D(cm, cam, qd, c4d);
    }
  }

  // ── candeeiros: postes (billboard fino), halos e poças de luz ──
  for (int s = -1; s <= 1; s += 2) for (float z : LAMPZ) {
    float fl = 0.9f + 0.1f * sinf(t * 9.f + z * 0.3f + s);
    float px, py, dz; if (project(cam, v3(s * 4.72f, 2.7f, z), px, py, dz)) {
      float w = std::max(0.6f, cam.focal * 0.09f / dz), h2 = cam.focal * 2.75f / dz;
      Col pc = fogged(linHex(0x0b111c), dz, st);
      pushQuad2D(cm, px - w, py - h2, px + w, py - h2, px + w, py + h2, px - w, py + h2, dz, pc);
    }
    pushSprite(cm, cam, v3(s * 3.9f, 5.12f, z), 1.2f, linHex(0xffc478), (0.2f + 0.3f * st.lamp) * fl);
    if (z > -76.f) pushSprite(cm, cam, v3(s * 3.1f, 0.04f, z), 2.3f, linHex(0xffba69), 0.03f + 0.085f * st.lamp, 0.36f);
  }

  // ── carros ──
  for (const Car& c : CARS) {
    float ft = fmodp(t, 600.f) / 0.05f; int sf = (int)ft; sf = std::min(sf, 12000); float fr = ft - sf;
    float z = c.arr[sf] + (c.arr[sf + 1] - c.arr[sf]) * fr; float x = c.lane;
    if (z > cam.pos.z + 3.f || z < -116.f) continue;
    Col body = fogged(mulC(c.col, 0.85f), cam.pos.z - z, st);
    Col glass = fogged(linHex(0x0a1322), cam.pos.z - z, st);
    if (c.dir > 0) { // frente (+z) visível
      V3 q[4] = {v3(x - 0.86f, 0.31f, z + 1.95f), v3(x + 0.86f, 0.31f, z + 1.95f), v3(x + 0.86f, 1.12f, z + 1.95f), v3(x - 0.86f, 1.12f, z + 1.95f)};
      Col c4[4] = {body, body, body, body}; pushQuad3D(cm, cam, q, c4);
      V3 q2[4] = {v3(x - 0.76f, 1.12f, z + 0.78f), v3(x + 0.76f, 1.12f, z + 0.78f), v3(x + 0.76f, 1.56f, z + 0.62f), v3(x - 0.76f, 1.56f, z + 0.62f)};
      Col g4[4] = {glass, glass, glass, glass}; pushQuad3D(cm, cam, q2, g4);
      pushSprite(cm, cam, v3(x, 0.62f, z + 2.02f), 0.6f, linHex(0xffe8c8), 0.65f, 0.55f);
      pushSprite(cm, cam, v3(x, 0.05f, z + 4.2f), 1.8f, linHex(0xffe0b0), 0.14f, 0.5f);
    } else { // traseira (−z) visível
      V3 q[4] = {v3(x - 0.86f, 0.31f, z - 1.95f), v3(x + 0.86f, 0.31f, z - 1.95f), v3(x + 0.86f, 1.12f, z - 1.95f), v3(x - 0.86f, 1.12f, z - 1.95f)};
      Col c4[4] = {body, body, body, body}; pushQuad3D(cm, cam, q, c4);
      V3 q2[4] = {v3(x - 0.76f, 1.12f, z - 0.62f), v3(x + 0.76f, 1.12f, z - 0.62f), v3(x + 0.76f, 1.56f, z - 0.78f), v3(x - 0.76f, 1.56f, z - 0.78f)};
      Col g4[4] = {glass, glass, glass, glass}; pushQuad3D(cm, cam, q2, g4);
      pushSprite(cm, cam, v3(x, 0.64f, z - 2.02f), 0.5f, linHex(0xff3b2e), 0.6f, 0.55f);
      pushSprite(cm, cam, v3(x, 0.05f, z - 3.6f), 1.8f, linHex(0xff5540), 0.1f, 0.5f);
    }
    if (c.taxi) pushSprite(cm, cam, v3(x, 1.42f, z - 0.1f), 0.22f, linHex(0xffd166), 0.8f);
  }

  // ── pessoas (billboards 2D com z = profundidade) ──
  const bool umbOn = st.rain > 0.32f;
  for (const Person& p : PEOPLE) {
    float x, z, gy, phase; bool moving = false, sideFacing = false, hasUmb = false;
    if (p.kind == 0) {
      z = -116.f + fmodp(p.z0 + p.dir * p.speed * t + 116.f, 138.f); x = p.x; gy = 0.14f; phase = p.speed * t * 5.2f + p.ph0; moving = true; sideFacing = false; hasUmb = umbOn && p.hasUmb;
    } else if (p.kind == 1) {
      float pp = fmodp(t + p.p0, 30.f);
      if (pp < 11.2f) { float f = pp / 11.2f; z = 24.f - (24.f - p.za) * f; x = p.side * 5.95f; gy = 0.14f; phase = (24.f - z) * 5.2f + p.ph0; moving = true; sideFacing = false; }
      else if (pp < 23.8f) { x = p.side * 5.5f; z = p.za; gy = 0.14f; phase = p.ph0; moving = false; }
      else { float f = (pp - 23.8f) / 6.2f; x = p.side * 5.5f - p.side * 11.f * f; z = p.za + (p.zb - p.za) * f; gy = 0.04f; phase = 11.f * f * 5.2f + p.ph0; moving = true; sideFacing = true; }
    } else { x = p.x; z = p.z0; gy = 0.14f; phase = 0; moving = false; }
    float sx, sy, dz; if (!project(cam, v3(x, gy, z), sx, sy, dz) || dz < 0.8f) continue;
    float hpx = cam.focal * (1.72f * p.scale) / dz; if (hpx < 2.5f) continue;
    float fg = clampf((dz - 26.f) / 96.f, 0.f, 1.f) * 0.92f;
    auto F2 = [&](Col c) { return lerpC(c, st.fog, fg); };
    Col coat = F2(mulC(p.coat, 0.75f + 0.12f * st.lamp)), pants = F2(mulC(p.pants, 0.9f)), skin = F2(mulC(p.skin, 0.9f)), hair = F2(mulC(p.hair, 0.8f));
    float z0 = dz - 0.0002f;
    float s = sinf(phase);
    // DSA — LOD por altura projetada (hierarquia de 3 níveis):
    if (hpx < 9.f) { // LOD 0 (≈6 tris): casaco + cabeça
      pushQuad2D(cm, sx - 0.15f * hpx, sy - 0.78f * hpx, sx + 0.15f * hpx, sy - 0.78f * hpx, sx + 0.17f * hpx, sy, sx - 0.17f * hpx, sy, z0, coat);
      pushDisc(cm, sx, sy - 0.86f * hpx, 0.075f * hpx, z0 - 0.01f, skin, 4);
      continue;
    }
    if (hpx < 30.f) { // LOD 1 (≈10 tris): pernas juntas (1 quad) + casaco + cabeça, sem braços
      pushQuad2D(cm, sx - 0.10f * hpx, sy - 0.46f * hpx, sx + 0.10f * hpx, sy - 0.46f * hpx, sx + 0.11f * hpx, sy, sx - 0.11f * hpx, sy, z0, pants);
      float shY1 = sy - 0.80f * hpx, hemY1 = sy - 0.27f * hpx;
      Col coatTop1 = F2(mulC(p.coat, 0.95f + 0.12f * st.lamp));
      pushTri(cm, sx - 0.155f * hpx, shY1, z0 - 0.002f, coatTop1, sx + 0.155f * hpx, shY1, z0 - 0.002f, coatTop1, sx + 0.19f * hpx, hemY1, z0 - 0.002f, coat);
      pushTri(cm, sx - 0.155f * hpx, shY1, z0 - 0.002f, coatTop1, sx + 0.19f * hpx, hemY1, z0 - 0.002f, coat, sx - 0.19f * hpx, hemY1, z0 - 0.002f, coat);
      pushDisc(cm, sx, sy - 0.87f * hpx, 0.074f * hpx, z0 - 0.006f, hair, 4);
      pushDisc(cm, sx, sy - 0.858f * hpx, 0.056f * hpx, z0 - 0.009f, skin, 4);
      continue;
    }
    // pernas
    float hipY = sy - 0.47f * hpx;
    for (int li = 0; li < 2; li++) {
      float lx = sx + (li == 0 ? -0.075f : 0.075f) * hpx; float w = 0.048f * hpx;
      float footX = lx, footY = sy;
      if (moving) {
        float sw = (li == 0 ? s : -s);
        if (sideFacing) footX += sw * 0.15f * hpx; else footY -= std::max(0.f, sw) * 0.11f * hpx;
      }
      pushQuad2D(cm, lx - w, hipY, lx + w, hipY, footX + w * 0.9f, footY, footX - w * 0.9f, footY, z0, pants);
    }
    // casaco (trapézio)
    float shY = sy - 0.80f * hpx, hemY = sy - 0.27f * hpx; float swT = 0.155f * hpx, swB = 0.19f * hpx;
    Col coatTop = F2(mulC(p.coat, 0.95f + 0.12f * st.lamp));
    pushTri(cm, sx - swT, shY, z0 - 0.002f, coatTop, sx + swT, shY, z0 - 0.002f, coatTop, sx + swB, hemY, z0 - 0.002f, coat);
    pushTri(cm, sx - swT, shY, z0 - 0.002f, coatTop, sx + swB, hemY, z0 - 0.002f, coat, sx - swB, hemY, z0 - 0.002f, coat);
    // braços (só a partir de 42 px de altura)
    if (hpx >= 42.f) for (int ai = 0; ai < 2; ai++) {
      float ax = sx + (ai == 0 ? -1.f : 1.f) * (swT + 0.02f * hpx); float ay = shY + 0.07f * hpx; float asw = 0.035f * hpx;
      float armSwing = moving ? (ai == 0 ? -s : s) * 0.06f * hpx : 0.f;
      pushQuad2D(cm, ax - asw, ay, ax + asw, ay, ax + asw + armSwing, sy - 0.36f * hpx, ax - asw + armSwing, sy - 0.36f * hpx, z0 - 0.004f, coat);
    }
    // cabeça: cabelo (atrás) + pele
    float hx = sx, hy = sy - 0.87f * hpx;
    pushDisc(cm, hx, hy - 0.016f * hpx, 0.079f * hpx, z0 - 0.006f, hair, 6);
    pushDisc(cm, hx, hy + 0.008f * hpx, 0.064f * hpx, z0 - 0.009f, skin, 6);
    // guarda-chuva
    if (hasUmb) {
      float ux = hx + 0.05f * hpx, uy = sy - 1.06f * hpx;
      pushQuad2D(cm, ux - 0.008f * hpx, sy - 0.95f * hpx, ux + 0.008f * hpx, sy - 0.95f * hpx, ux + 0.008f * hpx, uy, ux - 0.008f * hpx, uy, z0 - 0.012f, F2(linHex(0x1a1a1e)));
      pushDisc(cm, ux, uy, 0.27f * hpx, z0 - 0.014f, F2(mulC(p.umb, 0.85f)), 8);
      pushTri(cm, ux - 0.27f * hpx, uy, z0 - 0.013f, F2(mulC(p.umb, 0.45f)), ux + 0.27f * hpx, uy, z0 - 0.013f, F2(mulC(p.umb, 0.45f)), ux, uy + 0.09f * hpx, z0 - 0.013f, F2(mulC(p.umb, 0.7f)));
    }
  }

  // ── halo quente no fim da avenida ──
  pushSprite(cm, cam, v3(0, 2.2f, -112.f), 9.f, lerpC(st.hor, linHex(0xffb060), 0.4f), 0.16f + 0.07f * st.neon, 0.55f);

  // ── chuva (riscos aditivos em espaço de ecrã) ──
  if (st.rain > 0.02f) {
    int ND = 380;
    for (int i = 0; i < ND; i++) {
      float x0 = hashf(i * 2654435761u + 11u), y0 = hashf(i * 40503u + 7u), sp = 0.45f + 0.35f * hashf(i * 9176u + 3u), ln = 0.014f + 0.022f * hashf(i * 131u + 5u);
      float y = fmodp(y0 + sp * t, 1.12f) * H - 0.06f * H; float x = fmodp(x0 - 0.05f * t, 1.f) * W;
      Streak sk{x, y, ln * H, std::max(1.f, W / 270.f), 0.55f, 0.72f, 0.95f, 0.42f * st.rain}; cm.streaks.push_back(sk);
    }
  }
}


// ───────────────────────────── passe de render de um frame ─────────────────────────────
struct PostCtx { Ctx* C; };
static void workerBright(void* p, int id) { brightPass(((PostCtx*)p)->C, id); }
static void workerBlurH(void* p, int id) { blurH(((PostCtx*)p)->C, id); }
static void workerBlurV(void* p, int id) { blurV(((PostCtx*)p)->C, id); }
static void workerTone(void* p, int id) { tonemap(((PostCtx*)p)->C, id); }

static inline void renderFrame(Frame& F, Ctx& C, Pool& pool, Cmds& cm, float t) {
  double p0 = gProf ? nowS() : 0;
  State st; sampleState(t, st);
  Cam cam; makeCam(cam, t, F.W, F.H);
  C.pool = &pool;
  buildFrame(C, cm, F, cam, st, t);
  double p1 = gProf ? nowS() : 0;
  buildBuckets(C);
  double p2 = gProf ? nowS() : 0;
  pool.run(workerDrawBand, &C);
  double p3 = gProf ? nowS() : 0;
  PostCtx pc{&C};
  pool.run(workerBright, &pc);
  double p4 = gProf ? nowS() : 0;
  pool.run(workerBlurH, &pc);
  double p5 = gProf ? nowS() : 0;
  pool.run(workerBlurV, &pc);
  double p6 = gProf ? nowS() : 0;
  pool.run(workerTone, &pc);
  double p7 = gProf ? nowS() : 0;
  if (gProf) { gProfT[0] += p1 - p0; gProfT[1] += p2 - p1; gProfT[2] += p3 - p2; gProfT[3] += p4 - p3; gProfT[4] += p5 - p4; gProfT[5] += p6 - p5; gProfT[6] += p7 - p6; gProfT[7] += 1; }
}

static bool writePPM(const Frame& F, const char* path) {
  FILE* f = fopen(path, "wb"); if (!f) return false;
  fprintf(f, "P6\n%d %d\n255\n", F.W, F.H); fwrite(F.out.data(), 1, F.out.size(), f); fclose(f); return true;
}

// ───────────────────────────── main ─────────────────────────────
int main(int argc, char** argv) {
  int W = 270, H = 480, threads = (int)std::thread::hardware_concurrency(); if (threads < 1) threads = 1; if (threads > 64) threads = 64;
  long long frames = 1000000; float at = 0.f; const char* ppm = nullptr; const char* seqDir = nullptr; long long seqN = 0; bool quiet = false, raw = false, prof = false;
  for (int i = 1; i < argc; i++) {
    std::string a = argv[i];
    auto nextf = [&]() { return (float)atof(argv[++i]); };
    auto nexti = [&]() { return atoll(argv[++i]); };
    if (a == "--w") W = (int)nexti(); else if (a == "--h") H = (int)nexti(); else if (a == "--frames") frames = nexti();
    else if (a == "--threads") threads = (int)nexti(); else if (a == "--at") at = nextf(); else if (a == "--ppm") ppm = argv[++i];
    else if (a == "--seq") { seqDir = argv[++i]; seqN = nexti(); } else if (a == "--quiet") quiet = true; else if (a == "--raw") raw = true; else if (a == "--profile") prof = true;
    else { fprintf(stderr, "opção desconhecida: %s\n", a.c_str()); return 1; }
  }
  auto t0 = std::chrono::steady_clock::now();
  initLuts(); initScene();
  auto tInit = std::chrono::steady_clock::now();
  Frame F; initFrame(F, W, H);
  Pool pool(threads); Ctx C; Cmds cm; cm.tris.reserve(8192); cm.sprs.reserve(512); cm.streaks.reserve(1024);
  double initMs = std::chrono::duration<double, std::milli>(tInit - t0).count();
  if (!quiet) fprintf(stderr, "CIDADE AURUM · renderer C++ · %dx%d · %d threads · init %.1f ms\n", W, H, threads, initMs);

  if (ppm) { // um frame
    renderFrame(F, C, pool, cm, at);
    writePPM(F, ppm); fprintf(stderr, "PPM → %s (t=%.2fs)\n", ppm, at); return 0;
  }
  if (seqDir) { // sequência de frames (para ffmpeg)
    char path[1024];
    for (long long i = 0; i < seqN; i++) {
      float t = fmodp((float)i / FPS, FILM_DUR);
      renderFrame(F, C, pool, cm, t);
      snprintf(path, sizeof(path), "%s/f_%06lld.ppm", seqDir, i); writePPM(F, path);
    }
    fprintf(stderr, "sequência: %lld frames → %s\n", seqN, seqDir); return 0;
  }

  // ── benchmark ──
  gProf = prof;
  const long long LOOP = (long long)(FILM_DUR * FPS); // 18 000 frames = 600 s a 30 fps
  uint64_t checksum = 0;
  if (!quiet) fprintf(stderr, "benchmark: %lld frames (%0.2f h de filme a 30 fps; loop de %lld frames)\n", frames, (double)frames / FPS / 3600.0, LOOP);
  auto tb0 = std::chrono::steady_clock::now();
  long long done = 0;
  for (long long i = 0; i < frames; i++) {
    long long k = i % LOOP; float t = (float)k / FPS;
    renderFrame(F, C, pool, cm, t);
    if (raw) fwrite(F.out.data(), 1, F.out.size(), stdout);
    // checksum barato (impede que o compilador elimine trabalho e valida determinismo)
    const uint8_t* o = F.out.data(); size_t n = F.out.size();
    uint64_t h = checksum ^ (uint64_t)i; h ^= (uint64_t)o[(size_t)k * 97 % n] << 13; h ^= (uint64_t)o[n - 1 - ((size_t)k * 31 % n)] << 7; checksum = h * 1099511628211ull;
    done = i + 1;
    if (!quiet && (done % 50000 == 0 || done == frames)) { double el = std::chrono::duration<double>(std::chrono::steady_clock::now() - tb0).count(); fprintf(stderr, "  %lld/%lld frames · %.1fs · %.2f ms/frame · %.0f fps\n", done, frames, el, el * 1000.0 / done, done / el); }
  }
  double sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - tb0).count();
  double mpx = (double)W * H * frames / 1e6;
  if (prof) { const char* nm[7] = {"buildFrame", "buckets", "drawBand (céu+geom+sprites)", "brightPass", "blurH", "blurV", "tonemap"}; double sum = 0; for (int k = 0; k < 7; k++) sum += gProfT[k]; for (int k = 0; k < 7; k++) fprintf(stderr, "  %-30s %7.3f ms/frame  (%4.1f%%)\n", nm[k], gProfT[k] * 1000.0 / gProfT[7], 100.0 * gProfT[k] / sum); fprintf(stderr, "  %-30s %7.3f ms/frame\n", "TOTAL", sum * 1000.0 / gProfT[7]); fprintf(stderr, "    [drawBand] ceu %.3f · tris %.3f · sprites+chuva %.3f ms/frame\n", gPart[0] * 1000 / gProfT[7], gPart[1] * 1000 / gProfT[7], gPart[2] * 1000 / gProfT[7]); double n = gProfT[7]; fprintf(stderr, "    [stats/frame] tris %.0f (flat %.0f) · sub-px %.0f · px flat iterados %.0f escritos %.0f · px gouraud iterados %.0f escritos %.0f\n", gStat[0]/n, gStat[1]/n, gStat[6]/n, gStat[2]/n, gStat[3]/n, gStat[4]/n, gStat[5]/n); }
  if (raw) { fflush(stdout); fprintf(stderr, "raw: %lld frames em %.1fs (%.2f ms/frame · %.0f fps) · checksum %016llx\n", frames, sec, sec * 1000.0 / frames, frames / sec, (unsigned long long)checksum); return 0; }
  printf("{\n");
  printf("  \"renderer\": \"city_bench (C++ software rasterizer)\",\n");
  printf("  \"width\": %d, \"height\": %d, \"threads\": %d,\n", W, H, threads);
  printf("  \"frames\": %lld,\n", frames);
  printf("  \"seconds\": %.3f,\n", sec);
  printf("  \"ms_per_frame\": %.4f,\n", sec * 1000.0 / frames);
  printf("  \"fps\": %.2f,\n", frames / sec);
  printf("  \"mpx_per_s\": %.2f,\n", mpx / sec);
  printf("  \"film_hours_equiv_30fps\": %.2f,\n", (double)frames / FPS / 3600.0);
  printf("  \"init_ms\": %.2f,\n", initMs);
  printf("  \"checksum\": \"%016llx\"\n", (unsigned long long)checksum);
  printf("}\n");
  return 0;
}
