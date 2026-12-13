import { describe, expect, it } from "vitest";
import {
  ALERT_FLICKER_MS,
  EMERGENCY_LIGHTS,
  alertFlicker,
  computeLightTargets,
  dayWeather,
  isLightingSettled,
  lightVars,
  smoothToward,
  snapLightState,
  stepLighting,
  moonPosition,
  sunPosition,
  timePhase,
  weatherAt,
  type LightRuntime,
} from "./lighting";

function run(rt: LightRuntime, targets: ReturnType<typeof computeLightTargets>, ms: number, dt = 16): LightRuntime {
  let cur = rt;
  for (let t = 0; t < ms; t += dt) cur = stepLighting(cur, targets, dt);
  return cur;
}

describe("lighting targets", () => {
  it("derives night and the defcon tier flags", () => {
    expect(computeLightTargets(13, 5)).toMatchObject({ pool: 0, amber: 0, alert: false });
    expect(computeLightTargets(13, 4)).toMatchObject({ pool: 1, amber: 0, alert: false });
    expect(computeLightTargets(13, 3)).toMatchObject({ pool: 1, amber: 1, alert: false });
    expect(computeLightTargets(13, 2)).toMatchObject({ alert: true, amber: 0 });
    expect(computeLightTargets(2, 5).night).toBe(1);
  });
});

describe("smoothToward", () => {
  it("approaches the target with the given time constant, independent of frame size", () => {
    const one = smoothToward(0, 1, 3000, 3000);
    expect(one).toBeCloseTo(1 - Math.exp(-1), 5);
    let stepped = 0;
    for (let i = 0; i < 300; i++) stepped = smoothToward(stepped, 1, 10, 3000);
    expect(stepped).toBeCloseTo(one, 5);
  });
});

describe("stepLighting", () => {
  it("never strobes when the hour flips quickly at 5x speed", () => {
    const night = computeLightTargets(2, 5);
    const day = computeLightTargets(13, 5);
    let rt = snapLightState(day);
    let maxJump = 0;
    for (let i = 0; i < 40; i++) {
      const target = i % 2 === 0 ? night : day; // flips every 400ms
      for (let f = 0; f < 25; f++) {
        const next = stepLighting(rt, target, 16);
        maxJump = Math.max(maxJump, Math.abs(next.state.night - rt.state.night));
        rt = next;
      }
    }
    expect(maxJump).toBeLessThan(0.01);
    expect(rt.state.night).toBeGreaterThan(0.2);
    expect(rt.state.night).toBeLessThan(0.8);
  });

  it("stages the red alert: flicker, then beacons, then the sweep", () => {
    const alert = computeLightTargets(13, 2);
    let rt = snapLightState(computeLightTargets(13, 5));
    rt = stepLighting(rt, alert, 16);
    expect(rt.state.alertDark).toBeGreaterThan(0);
    expect(rt.state.beacons).toBe(0);
    expect(rt.state.sweep).toBe(0);

    rt = run(rt, alert, ALERT_FLICKER_MS + 100);
    expect(rt.state.beacons).toBeGreaterThan(0);
    expect(rt.state.sweep).toBe(0);

    rt = run(rt, alert, 900);
    expect(rt.state.beacons).toBe(1);
    expect(rt.state.sweep).toBe(1);
    // the normal lights drop to emergency power (a dim, not a blackout)
    expect(rt.state.lights).toBe(EMERGENCY_LIGHTS);
    expect(EMERGENCY_LIGHTS).toBeLessThan(1);
    // the slow amber/pool easing keeps the loop alive a few seconds longer, then it sleeps
    rt = run(rt, alert, 9000);
    expect(isLightingSettled(rt, alert)).toBe(true);
  });

  it("exits staged: the alert fades over 500ms, only then do the lights restore over ~1.2s", () => {
    const calm = computeLightTargets(13, 5);
    let rt = snapLightState(computeLightTargets(13, 2));
    const lightsInAlert = rt.state.lights;

    rt = run(rt, calm, 320);
    expect(rt.state.alertDark).toBeGreaterThan(0);
    expect(rt.state.lights).toBe(lightsInAlert);

    rt = run(rt, calm, 400);
    expect(rt.state.alertDark).toBe(0);
    expect(rt.state.lights).toBeGreaterThan(lightsInAlert);
    expect(rt.state.lights).toBeLessThan(1);

    rt = run(rt, calm, 1500);
    expect(rt.state.lights).toBe(1);
    rt = run(rt, calm, 9000);
    expect(isLightingSettled(rt, calm)).toBe(true);
  });

  it("flickers only during the first 150ms", () => {
    expect(alertFlicker(10)).toBeGreaterThan(0.5);
    expect(alertFlicker(45)).toBeLessThan(0.5);
    expect(alertFlicker(ALERT_FLICKER_MS)).toBe(1);
  });
});

describe("lightVars", () => {
  it("publishes every variable the overlays read, emissive stronger at night", () => {
    const day = lightVars(snapLightState(computeLightTargets(13, 5)).state);
    const night = lightVars(snapLightState(computeLightTargets(2, 5)).state);
    for (const key of ["--night", "--twilight", "--pool", "--amber", "--alert-dark", "--beacons", "--sweep", "--lights", "--emit"]) {
      expect(day[key]).toBeDefined();
    }
    expect(Number(night["--emit"])).toBeGreaterThan(Number(day["--emit"]));
  });
});

describe("time-of-day phases", () => {
  it("names the seven phases by hour", () => {
    expect(timePhase(2)).toBe("late-night");
    expect(timePhase(6)).toBe("dawn");
    expect(timePhase(9)).toBe("morning");
    expect(timePhase(12)).toBe("noon");
    expect(timePhase(15)).toBe("afternoon");
    expect(timePhase(18)).toBe("sunset");
    expect(timePhase(21)).toBe("night");
  });

  it("gives each phase its own signature", () => {
    const at = (h: number) => computeLightTargets(h, 5);
    expect(at(6).dawn).toBeGreaterThan(0.8);
    expect(at(6).dusk).toBe(0);
    expect(at(18).dusk).toBeGreaterThan(0.8);
    expect(at(18).dawn).toBe(0);
    expect(at(12.5).noon).toBeGreaterThan(0.9);
    expect(at(2).late).toBeGreaterThan(0.9);
    expect(at(21).late).toBe(0);
    // the city lights up through the evening and mostly goes dark in the small hours
    expect(at(21).city).toBeGreaterThan(at(3).city + 0.3);
    expect(at(12).city).toBe(0);
    // ceiling lights: off at noon, on at night, dimmed to a skeleton set late at night
    expect(at(12).interior).toBe(0);
    expect(at(21).interior).toBeGreaterThan(0.9);
    expect(at(3).interior).toBeLessThan(at(21).interior);
  });

  it("is continuous across every hour (no phase steps)", () => {
    let prev = computeLightTargets(0, 5);
    for (let h = 0.05; h <= 24; h += 0.05) {
      const cur = computeLightTargets(h, 5);
      for (const key of ["night", "dawn", "dusk", "noon", "late", "interior", "city", "shaftW", "shaftN"] as const) {
        expect(Math.abs(cur[key] - prev[key])).toBeLessThan(0.08);
      }
      prev = cur;
    }
  });

  it("lays window shafts by day (west in the morning, north toward sunset) and none at night", () => {
    const morning = computeLightTargets(8.5, 5);
    const afternoon = computeLightTargets(16.5, 5);
    expect(morning.shaftW).toBeGreaterThan(morning.shaftN);
    expect(afternoon.shaftN).toBeGreaterThan(afternoon.shaftW);
    expect(computeLightTargets(23, 5).shaftW + computeLightTargets(23, 5).shaftN).toBe(0);
    // low sun stretches the floor patch deeper than the noon sun
    expect(computeLightTargets(8, 5).shaftLen).toBeGreaterThan(computeLightTargets(12.5, 5).shaftLen);
  });

  it("puts the sun up by day and the moon up by night", () => {
    expect(sunPosition(12).up).toBe(1);
    expect(sunPosition(1).up).toBe(0);
    expect(moonPosition(1).up).toBeGreaterThan(0.9);
    expect(moonPosition(13).up).toBe(0);
    expect(sunPosition(8).x).toBeLessThan(sunPosition(17).x);
  });

  it("overcast dims the shafts and the sun", () => {
    const clear = computeLightTargets(10, 5);
    const grey = computeLightTargets(10, 5, { overcast: 0.9, rain: 1 });
    expect(grey.shaftW).toBeLessThan(clear.shaftW * 0.3);
    expect(grey.sunUp).toBeLessThan(clear.sunUp);
    expect(grey.rain).toBe(1);
  });

  it("publishes the time-of-day, weather and shaft variables", () => {
    const vars = lightVars(snapLightState(computeLightTargets(18, 5)).state);
    for (const key of ["--dawn", "--dusk", "--late", "--interior", "--city", "--overcast", "--rain", "--sun-x", "--shaft-len", "--shaft-color", "--haze", "--city-mid", "--cloud", "--day"]) {
      expect(vars[key]).toBeDefined();
    }
    expect(vars["--haze"]).toMatch(/^rgb\(/);
  });
});

describe("weather", () => {
  it("is deterministic per day", () => {
    expect(dayWeather(9)).toEqual(dayWeather(9));
    expect(weatherAt(300)).toEqual(weatherAt(300));
  });

  it("rains on at most one day in each block of four, never on day 1", () => {
    expect(dayWeather(1).rainDay).toBe(false);
    let rainy = 0;
    for (let block = 0; block < 100; block++) {
      let inBlock = 0;
      for (let d = 1; d <= 4; d++) if (dayWeather(block * 4 + d).rainDay) inBlock++;
      expect(inBlock).toBeLessThanOrEqual(1);
      rainy += inBlock;
    }
    expect(rainy).toBeGreaterThan(40);
    expect(rainy).toBeLessThanOrEqual(100);
  });

  it("only rains inside the day's window, and never when the tier has no weather", () => {
    let found = -1;
    for (let t = 0; t < 2000 && found < 0; t++) if (weatherAt(t, true).rain > 0) found = t;
    expect(found).toBeGreaterThan(0);
    expect(weatherAt(found, false).rain).toBe(0);
    expect(weatherAt(found, false).overcast).toBeGreaterThan(0.5);
  });
});
