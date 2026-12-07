export const STAGE02_STEPS = [
  { id: 1, key: 'downloadFw', label: '1.DownloadFW' },
  { id: 2, key: 'imei', label: '2.IMEI' },
  { id: 3, key: 'nicSno', label: '3.UID/NIC Sr.No' },
  { id: 4, key: 'led', label: '4.LED' },
  { id: 5, key: 'moduleVersion', label: '5.Module Version' },
  { id: 6, key: 'voltage', label: '6.Voltage' },
  { id: 7, key: 'csq', label: '7.CSQ' },
  { id: 8, key: 'selfDiag', label: '8.SelfDiag' },
  { id: 9, key: 'setServerMode', label: '9.Set ServerMode' },
  { id: 10, key: 'offVoltage', label: '10.OFF Voltage' },
  { id: 11, key: 'poweroff', label: '11.Poweroff' },
  { id: 12, key: 'db', label: '12.DB' },
  { id: 13, key: 'result', label: '13.Result' }
];

export const POSITION_ROWS = [
  ['Position1', 'Position4'],
  ['Position2', 'Position5'],
  ['Position3', 'Position6']
];

export const POSITION_KEYS = [
  'Position1',
  'Position4',
  'Position2',
  'Position5',
  'Position3',
  'Position6'
];

export const createEmptyPositionData = () =>
  STAGE02_STEPS.reduce((acc, step) => {
    acc[step.key] = '';
    return acc;
  }, {});

export const createEmptyStationPositions = () =>
  POSITION_KEYS.reduce((acc, pos) => {
    acc[pos] = createEmptyPositionData();
    return acc;
  }, {});

export const INITIAL_STATION_DATA = {
  left: createEmptyStationPositions(),
  right: createEmptyStationPositions()
};

export const SIMULATED_PASS_TEMPLATE = {
  downloadFw: () => `success(${(12.1 + Math.random() * 0.8).toFixed(2)})`,
  imei: () => `86741205${Math.floor(1000000 + Math.random() * 8999999)}`,
  nicSno: () => `${Math.floor(1000000000 + Math.random() * 8999999999)}`,
  led: () => 'success(14.32)',
  moduleVersion: () => 'EC618_V1.2.1_Z1G3(15.80)',
  voltage: () => `${(3.82 + Math.random() * 0.12).toFixed(2)}V(16.45)`,
  csq: () => `${Math.floor(22 + Math.random() * 8)},99(18.90)`,
  selfDiag: () => 'success(20.14)',
  setServerMode: () => 'OK(21.40)',
  offVoltage: () => `${(0.02 + Math.random() * 0.03).toFixed(2)}V(22.85)`,
  poweroff: () => 'success(24.10)',
  db: () => 'success(25.30)',
  result: () => 'Pass(25.48)'
};
