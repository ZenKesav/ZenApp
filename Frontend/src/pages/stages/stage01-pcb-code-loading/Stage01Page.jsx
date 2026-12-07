import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import Stage01TestConsole from '../../../components/stages/stage01-pcb-code-loading/Stage01TestConsole';
import { stage01Service } from '../../../services/stages/stage01.service';

export default function Stage01Page() {
  return (
    <div className="container-fluid px-0 pb-4">
      <StageWorkOrderOpticalBanner stageNumber={1} getRecords={stage01Service.getRecords} />
      <Stage01TestConsole />
    </div>
  );
}
