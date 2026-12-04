import React from 'react';
import StageWorkOrderOpticalBanner from '../../../components/common/hardware/StageWorkOrderOpticalBanner';
import { stage01Service } from '../../../services/stages/stage01.service';

export default function Stage01Page() {
  return (
    <div className="container-fluid px-0 pb-4">
      <StageWorkOrderOpticalBanner stageNumber={1} getRecords={stage01Service.getRecords} />
    </div>
  );
}
