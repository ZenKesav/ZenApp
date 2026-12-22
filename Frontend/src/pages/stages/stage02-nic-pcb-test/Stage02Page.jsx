import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import {
  useStageMaximize,
  StageMaximizeContainer
} from '../../../components/common/hardware/StageMaximizeWrapper';
import Stage02TestConsole from '../../../components/stages/stage02-nic-pcb-test/Stage02TestConsole';
import { stage02Service } from '../../../services/stages/stage02.service';

export default function Stage02Page() {
  const { isMaximized, toggleMaximize } = useStageMaximize(2);

  return (
    <StageMaximizeContainer isMaximized={isMaximized}>
      <StageWorkOrderOpticalBanner stageNumber={2} getRecords={stage02Service.getRecords} />
      <Stage02TestConsole isMaximized={isMaximized} onToggleMaximize={toggleMaximize} />
    </StageMaximizeContainer>
  );
}
