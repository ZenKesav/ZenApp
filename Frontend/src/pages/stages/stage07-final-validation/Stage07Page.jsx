import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import { stage07Service } from '../../../services/stages/stage07.service';

export default function Stage07Page() {
  return (
    <div className="container-fluid px-0 pb-4">
      <StageWorkOrderOpticalBanner stageNumber={7} getRecords={stage07Service.getRecords} />
    </div>
  );
}
