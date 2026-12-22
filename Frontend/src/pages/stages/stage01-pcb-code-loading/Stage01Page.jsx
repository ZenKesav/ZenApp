import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import {
  useStageMaximize,
  StageMaximizeContainer
} from '../../../components/common/hardware/StageMaximizeWrapper';
import Stage01TestConsole from '../../../components/stages/stage01-pcb-code-loading/Stage01TestConsole';
import { stage01Service } from '../../../services/stages/stage01.service';

export default function Stage01Page() {
  const { isMaximized, toggleMaximize } = useStageMaximize(1);

  return (
    <StageMaximizeContainer isMaximized={isMaximized}>
      <StageWorkOrderOpticalBanner stageNumber={1} getRecords={stage01Service.getRecords} />
      <Stage01TestConsole isMaximized={isMaximized} onToggleMaximize={toggleMaximize} />
    </StageMaximizeContainer>
  );
}
