import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import { stage02Service } from '../../../services/stages/stage02.service';

export default function Stage02Page() {
  return (
    <div className="container-fluid px-0 pb-4">
      <StageWorkOrderOpticalBanner stageNumber={2} getRecords={stage02Service.getRecords} />
    </div>
  );
}
