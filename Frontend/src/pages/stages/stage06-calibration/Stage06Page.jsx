import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import {
  useStageMaximize,
  StageMaximizeContainer
} from '../../../components/common/hardware/StageMaximizeWrapper';
import Stage06CalibrationConsole from '../../../components/stages/stage06-calibration/Stage06CalibrationConsole';
import { stage06Service } from '../../../services/stages/stage06.service';

export default function Stage06Page() {
  const { isMaximized, toggleMaximize } = useStageMaximize(6);

  return (
    <StageMaximizeContainer isMaximized={isMaximized} className="container-fluid px-0 pb-1">
      <StageWorkOrderOpticalBanner stageNumber={6} getRecords={stage06Service.getRecords} />
      <Stage06CalibrationConsole isMaximized={isMaximized} onToggleMaximize={toggleMaximize} />
    </StageMaximizeContainer>
  );
}
