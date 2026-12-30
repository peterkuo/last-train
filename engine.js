'use strict';

(function (root) {
  const FIXED_DT = 1 / 60;
  // 3-station line: each station has distance (meters) and slope (m/s^2 gravity effect)
  const STATIONS = [
    { name: '01', dist: 240, slope: 0.0, limitSpeed: 28 },
    { name: '02', dist: 340, slope: 0.6, limitSpeed: 32 },
    { name: '03', dist: 420, slope: -0.7, limitSpeed: 34 }
  ];
  // Throttle notch: -3 (full brake) .. 0 (coast) .. +3 (full power)
  const MIN_NOTCH = -3;
  const MAX_NOTCH = 3;

  function createInitialState() {
    return {
      status: 'playing', // 'playing' | 'stationResult' | 'summary'
      stationIdx: 0,
      targetDist: STATIONS[0].dist,
      slope: STATIONS[0].slope,
      limitSpeed: STATIONS[0].limitSpeed,
      pos: 0,         // meters traveled
      speed: 14,      // m/s initial approach speed
      notch: 0,       // -3..+3
      elapsed: 0,
      overSpeedSec: 0,
      results: [],    // { station, errorM, grade, score }
      totalScore: 0,
      totalAbsError: 0,
      events: []
    };
  }

  function loadStation(state, idx) {
    const st = STATIONS[idx];
    state.stationIdx = idx;
    state.targetDist = st.dist;
    state.slope = st.slope;
    state.limitSpeed = st.limitSpeed;
    state.pos = 0;
    state.speed = 14 + idx * 2;
    state.notch = 0;
    state.elapsed = 0;
    state.overSpeedSec = 0;
    state.status = 'playing';
  }

  function setNotch(state, n) {
    if (state.status !== 'playing') return false;
    const clamped = Math.max(MIN_NOTCH, Math.min(MAX_NOTCH, Math.round(n)));
    if (clamped === state.notch) return false;
    state.notch = clamped;
    state.events.push({ type: 'notch', notch: clamped });
    return true;
  }

  function evaluateStop(errorM, overSpeedSec) {
    const absErr = Math.abs(errorM);
    let grade = 'C';
    let score = 0;
    if (absErr <= 0.5) { grade = 'S'; score = 1000; }
    else if (absErr <= 1.5) { grade = 'A'; score = 850 - Math.round((absErr - 0.5) * 100); }
    else if (absErr <= 4.0) { grade = 'B'; score = 700 - Math.round((absErr - 1.5) * 80); }
    else if (absErr <= 12.0) { grade = 'C'; score = Math.max(100, 450 - Math.round((absErr - 4.0) * 40)); }
    else { grade = 'D'; score = 0; }
    const penalty = Math.min(200, Math.round(overSpeedSec * 40));
    score = Math.max(0, score - penalty);
    return { grade, score };
  }

  function stepFixed(state, dt = FIXED_DT) {
    state.events = [];
    if (state.status !== 'playing') return state;

    state.elapsed += dt;
    // Acceleration model (m/s^2): power notches +1..+3, brake notches -1..-3, gentle rolling resistance
    const powerAccel = state.notch > 0 ? state.notch * 1.45 : 0;
    const brakeDecel = state.notch < 0 ? state.notch * 2.15 : 0;
    const drag = state.speed > 0 ? -0.06 - 0.004 * state.speed : 0;
    const accel = powerAccel + brakeDecel + state.slope + drag;

    state.speed = Math.max(0, state.speed + accel * dt);
    if (state.speed > state.limitSpeed) state.overSpeedSec += dt;
    state.pos += state.speed * dt;

    // Stopped or overshot past +35m emergency stop
    const err = state.pos - state.targetDist;
    const overshotFar = err >= 35;
    const stoppedNear = state.speed <= 0.02 && state.pos > 20;

    if (stoppedNear || overshotFar) {
      state.speed = 0;
      const finalErr = overshotFar ? 35 : Math.round(err * 10) / 10;
      const { grade, score } = evaluateStop(finalErr, state.overSpeedSec);
      const entry = {
        station: STATIONS[state.stationIdx].name,
        errorM: finalErr,
        grade,
        score
      };
      state.results.push(entry);
      state.totalScore += score;
      state.totalAbsError = Math.round((state.totalAbsError + Math.abs(finalErr)) * 10) / 10;
      if (state.stationIdx + 1 >= STATIONS.length) {
        state.status = 'summary';
        state.events.push({ type: 'summary', entry });
      } else {
        state.status = 'stationResult';
        state.events.push({ type: 'stop', entry });
      }
    }

    return state;
  }

  function advanceStation(state) {
    if (state.status !== 'stationResult') return false;
    loadStation(state, state.stationIdx + 1);
    return true;
  }

  const api = {
    FIXED_DT,
    STATIONS,
    MIN_NOTCH,
    MAX_NOTCH,
    createInitialState,
    setNotch,
    evaluateStop,
    stepFixed,
    advanceStation
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LastTrainEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
