import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import Stage06CalibrationConsole from '../../../components/stages/stage06-calibration/Stage06CalibrationConsole';
import { stage06Service } from '../../../services/stages/stage06.service';

export default function Stage06Page() {
  return (
    <div className="container-fluid px-0 pb-1">
      <StageWorkOrderOpticalBanner stageNumber={6} getRecords={stage06Service.getRecords} />
      <Stage06CalibrationConsole />
    </div>
  );
}
