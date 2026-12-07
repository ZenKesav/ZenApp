export const STAGE01_STEPS = [
  { id: 1, key: 'downloadFw', label: '1.Download FW' },
  { id: 2, key: 'uid', label: '2.UID' },
  { id: 3, key: 'fwVersion', label: '3.FW Version' },
  { id: 4, key: 'keyAndButton', label: '4.Key And Button' },
  { id: 5, key: 'lcd', label: '5.LCD' },
  { id: 6, key: 'rtcInit', label: '6.RTC Init' },
  { id: 7, key: 'calibrateFreq', label: '7.Calibrate Freq' },
  { id: 8, key: 'supplyCheck', label: '8.Supply Check' },
  { id: 9, key: 'relayTest', label: '9.Relay Test' },
  { id: 10, key: 'supCapCheck', label: '10.SupCap Check' },
  { id: 11, key: 'selfDiagnostic', label: '11.Self Diagnostic' },
  { id: 12, key: 'batteryCheck', label: '12.Battery Check' },
  { id: 13, key: 'measureCheck', label: '13.Measure Check' },
  { id: 14, key: 'hall3d', label: '14.3D HALL' },
  { id: 15, key: 'offTest', label: '15.OFF Test' },
  { id: 16, key: 'setTestStatus', label: '16.Set Test Status' },
  { id: 17, key: 'db', label: '17.DB' },
  { id: 18, key: 'result', label: '18.Result' }
];

export const POSITION_ROWS = [
  ['Position1', 'Position3'],
  ['Position2', 'Position4']
];

export const createEmptyPositionData = () =>
  STAGE01_STEPS.reduce((acc, step) => {
    acc[step.key] = '';
    return acc;
  }, {});

export const INITIAL_STATION_DATA = {
  left: {
    Position1: createEmptyPositionData(),
    Position3: createEmptyPositionData(),
    Position2: createEmptyPositionData(),
    Position4: createEmptyPositionData()
  },
  right: {
    Position1: createEmptyPositionData(),
    Position3: createEmptyPositionData(),
    Position2: createEmptyPositionData(),
    Position4: createEmptyPositionData()
  }
};

export const SIMULATED_PASS_TEMPLATE = {
  downloadFw: () => `success(${(15.4 + Math.random() * 0.6).toFixed(2)})`,
  uid: () => `000000000000000${Math.floor(75750 + Math.random() * 200)}(08)(25.52)`,
  fwVersion: () => 'V01.47_11/28(26.96)',
  keyAndButton: () => 'success (29.01)',
  lcd: () => 'success (37.80)',
  rtcInit: () => 'V100.00_522d80466143,+CON+522d80466146,32,213200',
  calibrateFreq: () => `${(32768 + Math.random() * 1.5).toFixed(2)} | ${(22 + Math.random() * 2).toFixed(1)}(50.06)`,
  supplyCheck: () => `${(3.8 + Math.random() * 0.2).toFixed(2)} | ${(12.6 + Math.random() * 0.1).toFixed(2)}(50.85)`,
  relayTest: () => '02(56.40)',
  supCapCheck: () => 'skip',
  selfDiagnostic: () => 'success (57.03)',
  batteryCheck: () => '3.65 | 3.28 | 0.3 | 0.2 | 3.457 | 3.26 | 0.213 | 0.006(57.76)',
  measureCheck: () => '195.37 | 2.254 | 2.288(58.34)',
  hall3d: () => '0 | -4 | -2',
  offTest: () => '5.1 | 5.2 | 5.3 | 3.65 | 3.26(65.53)',
  setTestStatus: () => 'skip (70.30)',
  db: () => 'success(79.55)',
  result: () => 'Pass(79.72)'
};
