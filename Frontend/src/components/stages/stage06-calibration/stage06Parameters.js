export const STAGE06_PARAMETERS = [
  { key: 'uid', label: 'UID', group: 'Meter', width: '90px' },
  { key: 'status', label: 'Status', group: 'Meter', width: '80px' },
  { key: 'relayTestCh1', label: 'Relay Test ch1', group: 'Relay & Init', width: '125px' },
  { key: 'relayTestCh2', label: 'Relay Test ch2', group: 'Relay & Init', width: '125px' },
  { key: 'calibrateInit', label: 'Calibrate Init', group: 'Relay & Init', width: '105px' },
  { key: 'phaseCalibrate', label: 'Phase Calibrate', group: 'Phase Calibration', width: '115px' },
  { key: 'phaseErr1_0Ib_0_5L', label: 'PhaseErr 1.0Ib 0.5L', group: 'Phase Calibration', width: '120px', isNumeric: true },
  { key: 'phaseErr2_1_0Ib_0_5L', label: 'PhaseErr2 1.0Ib 0.5L', group: 'Phase Calibration', width: '140px', isNumeric: true },
  { key: 'netralCalibrate', label: 'Netral Calibrate', group: 'Neutral Calibration', width: '115px' },
  { key: 'netralErr1_0Ib_0_5L', label: 'NetralErr 1.0Ib 0.5L', group: 'Neutral Calibration', width: '120px', isNumeric: true },
  { key: 'netralErr2_1_0Ib_0_5L', label: 'NetralErr2 1.0Ib 0.5L', group: 'Neutral Calibration', width: '140px', isNumeric: true },
  { key: 'setMode0', label: 'Set Mode0', group: 'Mode', width: '90px' },

  // Phase Accuracy Tests
  { key: 'phaseUpf5Ib', label: 'Phase UPF 5%IB', group: 'Phase UPF', width: '105px', isNumeric: true },
  { key: 'phaseUpf10Ib', label: 'Phase UPF 10%IB', group: 'Phase UPF', width: '110px', isNumeric: true },
  { key: 'phaseUpfIb', label: 'Phase UPF IB', group: 'Phase UPF', width: '100px', isNumeric: true },
  { key: 'phaseUpfImax', label: 'Phase UPF Imax', group: 'Phase UPF', width: '105px', isNumeric: true },

  { key: 'phase050PfLag10Ib', label: 'Phase 0.50 PF (Lag) 10%IB', group: 'Phase 0.50 Lag', width: '130px', isNumeric: true },
  { key: 'phase050PfLag20Ib', label: 'Phase 0.50 PF (Lag) 20%IB', group: 'Phase 0.50 Lag', width: '130px', isNumeric: true },
  { key: 'phase050PfLagIb', label: 'Phase 0.50 PF (Lag) IB', group: 'Phase 0.50 Lag', width: '120px', isNumeric: true },
  { key: 'phase050PfLagImax', label: 'Phase 0.50 PF (Lag) Imax', group: 'Phase 0.50 Lag', width: '125px', isNumeric: true },

  { key: 'phase08PfLead10Ib', label: 'Phase 0.8 PF (Lead) 10%IB', group: 'Phase 0.8 Lead', width: '130px', isNumeric: true },
  { key: 'phase08PfLead20Ib', label: 'Phase 0.8 PF (Lead) 20%IB', group: 'Phase 0.8 Lead', width: '130px', isNumeric: true },
  { key: 'phase08PfLeadIb', label: 'Phase 0.8 PF (Lead) IB', group: 'Phase 0.8 Lead', width: '120px', isNumeric: true },
  { key: 'phase08PfLeadImax', label: 'Phase 0.8 PF (Lead) Imax', group: 'Phase 0.8 Lead', width: '125px', isNumeric: true },

  // Neutral Accuracy Tests
  { key: 'neutralUpf5Ib', label: 'Neutral UPF 5%IB', group: 'Neutral UPF', width: '110px', isNumeric: true },
  { key: 'neutralUpf10Ib', label: 'Neutral UPF 10%IB', group: 'Neutral UPF', width: '115px', isNumeric: true },
  { key: 'neutralUpfIb', label: 'Neutral UPF IB', group: 'Neutral UPF', width: '105px', isNumeric: true },
  { key: 'neutralUpfImax', label: 'Neutral UPF Imax', group: 'Neutral UPF', width: '110px', isNumeric: true },

  { key: 'neutral050PfLag10Ib', label: 'Neutral 0.50 PF (Lag) 10%IB', group: 'Neutral 0.50 Lag', width: '135px', isNumeric: true },
  { key: 'neutral050PfLag20Ib', label: 'Neutral 0.50 PF (Lag) 20%IB', group: 'Neutral 0.50 Lag', width: '135px', isNumeric: true },
  { key: 'neutral050PfLagIb', label: 'Neutral 0.50 PF (Lag) IB', group: 'Neutral 0.50 Lag', width: '125px', isNumeric: true },
  { key: 'neutral050PfLagImax', label: 'Neutral 0.50 PF (Lag) Imax', group: 'Neutral 0.50 Lag', width: '130px', isNumeric: true },

  { key: 'neutral08PfLead10Ib', label: 'Neutral 0.8 PF (Lead) 10%IB', group: 'Neutral 0.8 Lead', width: '135px', isNumeric: true },
  { key: 'neutral08PfLead20Ib', label: 'Neutral 0.8 PF (Lead) 20%IB', group: 'Neutral 0.8 Lead', width: '135px', isNumeric: true },
  { key: 'neutral08PfLeadIb', label: 'Neutral 0.8 PF (Lead) IB', group: 'Neutral 0.8 Lead', width: '125px', isNumeric: true },
  { key: 'neutral08PfLeadImax', label: 'Neutral 0.8 PF (Lead) Imax', group: 'Neutral 0.8 Lead', width: '130px', isNumeric: true },

  // Finalization
  { key: 'setTestStatus', label: 'Set Test Status', group: 'Final', width: '110px' },
  { key: 'db', label: 'DB', group: 'Final', width: '80px' },
  { key: 'result', label: 'Result', group: 'Final', width: '90px' }
];

export const STAGE06_POSITIONS = Array.from({ length: 50 }, (_, idx) => {
  const posNum = String(idx + 1).padStart(2, '0');
  const comPort = `COM${idx + 1}`;
  return {
    id: idx + 1,
    comPort,
    label: `${posNum}(${comPort})`
  };
});

export const createEmptyStage06Row = (position) => {
  const row = {
    id: position.id,
    comPort: position.comPort,
    positionLabel: position.label
  };
  STAGE06_PARAMETERS.forEach((param) => {
    row[param.key] = '';
  });
  return row;
};

export const createInitialStage06Rows = () =>
  STAGE06_POSITIONS.map((pos) => createEmptyStage06Row(pos));

const randSigned = (maxAbs = 0.08, decimals = 3) =>
  Number(((Math.random() * 2 - 1) * maxAbs).toFixed(decimals)).toString();

const randTinySci = () => {
  const val = (Math.random() * 2 - 1) * 0.0005;
  return val.toFixed(9);
};

export const SIMULATED_STAGE06_GENERATOR = {
  uid: (idx) => String(674011 + idx * 137 + Math.floor(Math.random() * 50)),
  status: () => 'success',
  relayTestCh1: () => `success(${(4.3 + Math.random() * 5.7).toFixed(3)})`,
  relayTestCh2: () => `success(${(8.7 + Math.random() * 1.2).toFixed(3)})`,
  calibrateInit: () => 'success',
  phaseCalibrate: () => 'success',
  phaseErr1_0Ib_0_5L: () => randSigned(0.14, 2),
  phaseErr2_1_0Ib_0_5L: () => randTinySci(),
  netralCalibrate: () => 'success',
  netralErr1_0Ib_0_5L: () => randSigned(0.12, 2),
  netralErr2_1_0Ib_0_5L: () => randTinySci(),
  setMode0: () => 'success',
  phaseUpf5Ib: () => randSigned(0.07, 3),
  phaseUpf10Ib: () => randSigned(0.06, 3),
  phaseUpfIb: () => randSigned(0.12, 3),
  phaseUpfImax: () => randSigned(0.12, 3),
  phase050PfLag10Ib: () => randSigned(0.25, 3),
  phase050PfLag20Ib: () => randSigned(0.25, 3),
  phase050PfLagIb: () => randSigned(0.30, 3),
  phase050PfLagImax: () => randSigned(0.25, 3),
  phase08PfLead10Ib: () => randSigned(0.15, 3),
  phase08PfLead20Ib: () => randSigned(0.08, 3),
  phase08PfLeadIb: () => randSigned(0.06, 3),
  phase08PfLeadImax: () => randSigned(0.08, 3),
  neutralUpf5Ib: () => randSigned(0.14, 3),
  neutralUpf10Ib: () => randSigned(0.10, 3),
  neutralUpfIb: () => randSigned(0.12, 3),
  neutralUpfImax: () => randSigned(0.12, 3),
  neutral050PfLag10Ib: () => randSigned(0.25, 3),
  neutral050PfLag20Ib: () => randSigned(0.25, 3),
  neutral050PfLagIb: () => randSigned(0.25, 3),
  neutral050PfLagImax: () => randSigned(0.25, 3),
  neutral08PfLead10Ib: () => randSigned(0.15, 3),
  neutral08PfLead20Ib: () => randSigned(0.08, 3),
  neutral08PfLeadIb: () => randSigned(0.06, 3),
  neutral08PfLeadImax: () => randSigned(0.08, 3),
  setTestStatus: () => 'success',
  db: () => 'success',
  result: () => 'PASS'
};
