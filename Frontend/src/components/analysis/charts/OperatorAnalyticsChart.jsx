import React, { useState, useEffect } from 'react';
import Chart from 'react-apexcharts';

export const OperatorTrendChart = ({ trendData = [], timeframe = 'day' }) => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const categories = trendData.map(t => t.label || t.time || '');
  const passedSeries = trendData.map(t => t.passed || 0);
  const failedSeries = trendData.map(t => t.failed || 0);
  const yieldSeries = trendData.map(t => t.yieldPct || 100);

  const getTimeframeTitle = () => {
    switch (timeframe) {
      case 'shift': return 'Hourly Test Execution Output (Active Shift)';
      case 'day': return 'Daily Hourly Test Execution Stream';
      case 'week': return 'Weekly Production Output Trend';
      case 'month': return 'Monthly Production Breakdown by Week';
      case 'year': return 'Yearly Historical Work Performance';
      default: return 'Production Output Trend';
    }
  };

  const options = {
    chart: {
      type: 'bar',
      height: 350,
      toolbar: { show: false },
      zoom: { enabled: false }
    },
    colors: ['#0d6efd', '#dc3545', '#198754'],
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: '50%',
        borderRadius: 4,
        borderRadiusApplication: 'end'
      }
    },
    dataLabels: { enabled: false },
    stroke: { show: true, width: 2, colors: ['transparent'] },
    xaxis: {
      categories,
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: {
        style: { fontSize: '11px', fontFamily: 'Inter, sans-serif' }
      }
    },
    yaxis: [
      {
        title: { text: 'Test Executions (Units)', style: { color: '#495057', fontSize: '12px' } },
        labels: { formatter: (val) => Math.round(val) }
      }
    ],
    legend: {
      position: 'top',
      horizontalAlign: 'right',
      fontFamily: 'Inter, sans-serif',
      fontSize: '12px'
    },
    grid: { borderColor: '#f1f1f1' },
    tooltip: {
      shared: true,
      intersect: false,
      y: {
        formatter: (val, { seriesIndex }) => {
          if (seriesIndex === 0) return `${val} passed tests`;
          if (seriesIndex === 1) return `${val} failed/rejected tests`;
          return `${val}% yield`;
        }
      }
    }
  };

  const series = [
    { name: 'Passed Stage Tests', data: passedSeries },
    { name: 'Failed / Hold Tests', data: failedSeries }
  ];

  return (
    <div className="card shadow-sm h-100 border-0">
      <div className="card-header bg-white py-3 px-4 d-flex justify-content-between align-items-center border-bottom">
        <div>
          <h5 className="mb-0 fw-bold text-dark">{getTimeframeTitle()}</h5>
          <small className="text-secondary">Operator stage executions and quality yield rate</small>
        </div>
        <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1 uppercase font-mono text-xs">
          <i className="ti ti-chart-bar me-1"></i>{timeframe.toUpperCase()} ANALYTICS
        </span>
      </div>
      <div className="card-body p-4">
        {isMounted ? (
          <Chart options={options} series={series} type="bar" height={320} />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};

export const OperatorStageDistributionChart = ({ stageBreakdown = [] }) => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const isSingleStage = stageBreakdown.length === 1;
  const singleStage = isSingleStage ? stageBreakdown[0] : null;

  const labels = isSingleStage
    ? ['Passed Stage Tests', 'Failed / Re-tests', 'Hold / Pending Tests']
    : stageBreakdown.map(s => `Stage ${s.stage_id}`);

  const series = isSingleStage
    ? [singleStage?.passed || 0, singleStage?.failed || 0, singleStage?.hold || 0]
    : stageBreakdown.map(s => s.total || 0);

  const colors = isSingleStage
    ? ['#198754', '#dc3545', '#ffc107']
    : [
        '#0d6efd', '#6610f2', '#6f42c1', '#d63384', '#dc3545',
        '#fd7e14', '#ffc107', '#198754', '#20c997', '#0dcaf0', '#495057'
      ];

  const options = {
    chart: {
      type: 'donut',
      height: 320
    },
    labels,
    colors,
    legend: {
      position: 'bottom',
      fontFamily: 'Inter, sans-serif',
      fontSize: '11px',
      horizontalAlign: 'center'
    },
    dataLabels: { enabled: true, formatter: (val) => `${val.toFixed(0)}%` },
    plotOptions: {
      pie: {
        donut: {
          size: '65%',
          labels: {
            show: true,
            total: {
              show: true,
              label: isSingleStage ? `Stage ${singleStage?.stage_id}` : 'Total Tests',
              formatter: (w) => w.globals.seriesTotals.reduce((a, b) => a + b, 0)
            }
          }
        }
      }
    },
    tooltip: {
      y: {
        formatter: (val, { seriesIndex }) => {
          if (isSingleStage) {
            return `${val} tests (${labels[seriesIndex]})`;
          }
          const stg = stageBreakdown[seriesIndex];
          return `${val} executions (${stg ? stg.stage_name : ''})`;
        }
      }
    }
  };

  return (
    <div className="card shadow-sm h-100 border-0">
      <div className="card-header bg-white py-3 px-4 border-bottom">
        <h5 className="mb-0 fw-bold text-dark">
          {isSingleStage ? `Stage ${singleStage?.stage_id} Quality Distribution` : 'Stage Work Distribution'}
        </h5>
        <small className="text-secondary">
          {isSingleStage ? `Quality breakdown for ${singleStage?.stage_name}` : 'Testing workload split by production stage'}
        </small>
      </div>
      <div className="card-body p-4 d-flex align-items-center justify-content-center">
        {isMounted ? (
          <Chart options={options} series={series} type="donut" height={320} width="100%" />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};

export const Stage4AreaOverviewChart = ({ trendData = [], timeframe = 'day' }) => {
  const [showingBoth, setShowingBoth] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const hasData = Array.isArray(trendData) && trendData.length > 0;
  const categories = hasData
    ? trendData.map(t => t.label || t.time || '')
    : ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'];
  const cycleSeries = hasData ? trendData.map(t => Number(t.cycles) || 0) : Array(8).fill(0);
  const channelSeries = hasData ? trendData.map(t => Number(t.channels ?? t.total) || 0) : Array(8).fill(0);
  const passedSeries = hasData ? trendData.map(t => Number(t.channelPassed ?? t.passed) || 0) : Array(8).fill(0);
  const failedSeries = hasData ? trendData.map(t => Number(t.channelFailed ?? t.failed) || 0) : Array(8).fill(0);
  const printedSeries = hasData ? trendData.map(t => Number(t.printed) || 0) : Array(8).fill(0);
  const qrValidatedSeries = hasData ? trendData.map(t => Number(t.qrValidated) || 0) : Array(8).fill(0);

  const options = {
    chart: {
      type: 'area',
      height: 390,
      zoom: { enabled: false },
      toolbar: { show: false }
    },
    colors: ['#6366f1', '#E66239', '#198754', '#dc3545', '#0ea5e9', '#8b5cf6'],
    stroke: { width: [2.5, 2.5, 2.5, 2, 2.5, 2.5], curve: 'smooth' },
    markers: { size: 4, hover: { sizeOffset: 2 } },
    dataLabels: {
      enabled: true,
      style: { fontSize: '10.5px', fontFamily: 'Inter, sans-serif', fontWeight: 600 },
      background: {
        enabled: true,
        borderRadius: 4,
        padding: 3,
        borderWidth: 0,
        opacity: 0.95
      }
    },
    fill: {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        inverseColors: false,
        opacityFrom: 0.25,
        opacityTo: 0.03,
        stops: [20, 65, 100]
      }
    },
    xaxis: {
      categories,
      tickPlacement: 'on',
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: {
        style: { fontSize: '11px', fontFamily: 'Inter, sans-serif' }
      }
    },
    yaxis: {
      title: { text: 'Count', style: { color: '#495057', fontSize: '12px' } },
      labels: { formatter: (val) => Math.round(val) }
    },
    grid: { borderColor: '#f1f1f1' },
    tooltip: {
      shared: true,
      y: {
        formatter: (val) => `${val}`
      }
    },
    legend: {
      position: 'top',
      horizontalAlign: 'right',
      fontFamily: 'Inter, sans-serif',
      fontSize: '12px'
    }
  };

  const series = showingBoth
    ? [
        { name: 'Total Cycles', data: cycleSeries },
        { name: 'Total Channels', data: channelSeries },
        { name: 'Pass Count', data: passedSeries },
        { name: 'Failed Count', data: failedSeries },
        { name: 'Printed Count', data: printedSeries },
        { name: 'QR Validated', data: qrValidatedSeries }
      ]
    : [
        { name: 'Total Channels', data: channelSeries },
        { name: 'Pass Count', data: passedSeries }
      ];

  const getTitle = () => {
    switch (timeframe) {
      case 'week': return 'Weekly Production Overview';
      case 'month': return 'Monthly Production Overview';
      case 'year': return 'Yearly Production Overview';
      default: return 'Daily Production Overview';
    }
  };

  return (
    <div className="card shadow-sm border-0">
      <div className="card-body p-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-3 gap-2">
          <div>
            <h5 className="mb-0 fw-bold text-dark">{getTitle()}</h5>
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm fw-medium"
              onClick={() => setShowingBoth(prev => !prev)}
            >
              {showingBoth ? 'Show Total Only' : 'Show Comparison'}
            </button>
          </div>
        </div>

        {isMounted ? (
          <Chart options={options} series={series} type="area" height={390} />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};

export const Stage8AreaOverviewChart = ({ trendData = [], timeframe = 'day' }) => {
  const [showingAll, setShowingAll] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const hasData = Array.isArray(trendData) && trendData.length > 0;
  const categories = hasData
    ? trendData.map(t => t.label || t.time || '')
    : ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
  const totalSeries = hasData ? trendData.map(t => Number(t.total) || 0) : Array(10).fill(0);
  const passSeries = hasData ? trendData.map(t => Number(t.passed) || 0) : Array(10).fill(0);
  const failSeries = hasData ? trendData.map(t => Number(t.failed) || 0) : Array(10).fill(0);
  const duplicateSeries = hasData ? trendData.map(t => Number(t.duplicate) || 0) : Array(10).fill(0);

  const options = {
    chart: {
      type: 'area',
      height: 360,
      zoom: { enabled: false },
      toolbar: { show: false }
    },
    colors: ['#6366f1', '#198754', '#dc3545', '#f59e0b'],
    stroke: { width: [2.5, 2.5, 2, 2], curve: 'smooth' },
    markers: { size: 4, hover: { sizeOffset: 2 } },
    dataLabels: {
      enabled: true,
      style: { fontSize: '10.5px', fontFamily: 'Inter, sans-serif', fontWeight: 600 },
      background: {
        enabled: true,
        borderRadius: 4,
        padding: 3,
        borderWidth: 0,
        opacity: 0.95
      }
    },
    fill: {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        inverseColors: false,
        opacityFrom: 0.25,
        opacityTo: 0.03,
        stops: [20, 65, 100]
      }
    },
    xaxis: {
      categories,
      tickPlacement: 'on',
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { fontSize: '11px', fontFamily: 'Inter, sans-serif' } }
    },
    yaxis: {
      title: { text: 'Count', style: { color: '#495057', fontSize: '12px' } },
      labels: { formatter: (val) => Math.round(val) }
    },
    grid: { borderColor: '#f1f1f1' },
    tooltip: { shared: true, y: { formatter: (val) => `${val}` } },
    legend: {
      position: 'top',
      horizontalAlign: 'right',
      fontFamily: 'Inter, sans-serif',
      fontSize: '12px'
    }
  };

  const series = showingAll
    ? [
        { name: 'Total Count', data: totalSeries },
        { name: 'Pass Count', data: passSeries },
        { name: 'Fail Count', data: failSeries },
        { name: 'Duplicate Count', data: duplicateSeries }
      ]
    : [{ name: 'Total Count', data: totalSeries }];

  const getTitle = () => {
    switch (timeframe) {
      case 'week': return 'Weekly Production Overview';
      case 'month': return 'Monthly Production Overview';
      case 'year': return 'Yearly Production Overview';
      default: return 'Daily Production Overview';
    }
  };

  return (
    <div className="card shadow-sm border-0">
      <div className="card-body p-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-3 gap-2">
          <div>
            <h5 className="mb-0 fw-bold text-dark">{getTitle()}</h5>
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm fw-medium"
              onClick={() => setShowingAll(prev => !prev)}
            >
              {showingAll ? 'Show Total Only' : 'Show Comparison'}
            </button>
          </div>
        </div>

        {isMounted ? (
          <Chart options={options} series={series} type="area" height={360} />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};

export const Stage9AreaOverviewChart = ({ trendData = [], timeframe = 'day' }) => {
  const [showingAll, setShowingAll] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const hasData = Array.isArray(trendData) && trendData.length > 0;
  const categories = hasData
    ? trendData.map(t => t.label || t.time || '')
    : ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
  const totalSeries = hasData ? trendData.map(t => Number(t.total) || 0) : Array(10).fill(0);
  const passSeries = hasData ? trendData.map(t => Number(t.passed) || 0) : Array(10).fill(0);
  const printedSeries = hasData ? trendData.map(t => Number(t.s9Printed) || 0) : Array(10).fill(0);
  const pendingPrintSeries = hasData ? trendData.map(t => Number(t.s9PendingPrint) || 0) : Array(10).fill(0);
  const failSeries = hasData ? trendData.map(t => Number(t.failed) || 0) : Array(10).fill(0);

  const options = {
    chart: {
      type: 'area',
      height: 390,
      zoom: { enabled: false },
      toolbar: { show: false }
    },
    colors: ['#6366f1', '#198754', '#0ea5e9', '#f59e0b', '#dc3545'],
    stroke: { width: [2.5, 2.5, 2.5, 2, 2], curve: 'smooth' },
    markers: { size: 4, hover: { sizeOffset: 2 } },
    dataLabels: {
      enabled: true,
      style: { fontSize: '10.5px', fontFamily: 'Inter, sans-serif', fontWeight: 600 },
      background: {
        enabled: true,
        borderRadius: 4,
        padding: 3,
        borderWidth: 0,
        opacity: 0.95
      }
    },
    fill: {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        inverseColors: false,
        opacityFrom: 0.25,
        opacityTo: 0.03,
        stops: [20, 65, 100]
      }
    },
    xaxis: {
      categories,
      tickPlacement: 'on',
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: {
        style: { fontSize: '11px', fontFamily: 'Inter, sans-serif' }
      }
    },
    yaxis: {
      title: { text: 'Count', style: { color: '#495057', fontSize: '12px' } },
      labels: { formatter: (val) => Math.round(val) }
    },
    grid: { borderColor: '#f1f1f1' },
    tooltip: {
      shared: true,
      y: {
        formatter: (val) => `${val}`
      }
    },
    legend: {
      position: 'top',
      horizontalAlign: 'right',
      fontFamily: 'Inter, sans-serif',
      fontSize: '12px'
    }
  };

  const series = showingAll
    ? [
        { name: 'Total Count', data: totalSeries },
        { name: 'Pass Count', data: passSeries },
        { name: 'Printed Count', data: printedSeries },
        { name: 'Pending Print', data: pendingPrintSeries },
        { name: 'Fail Count', data: failSeries }
      ]
    : [
        { name: 'Total Count', data: totalSeries },
        { name: 'Printed Count', data: printedSeries }
      ];

  const getTitle = () => {
    switch (timeframe) {
      case 'week': return 'Weekly Production Overview';
      case 'month': return 'Monthly Production Overview';
      case 'year': return 'Yearly Production Overview';
      default: return 'Daily Production Overview';
    }
  };

  return (
    <div className="card shadow-sm border-0">
      <div className="card-body p-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-3 gap-2">
          <div>
            <h5 className="mb-0 fw-bold text-dark">{getTitle()}</h5>
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm fw-medium"
              onClick={() => setShowingAll(prev => !prev)}
            >
              {showingAll ? 'Show Total Only' : 'Show Comparison'}
            </button>
          </div>
        </div>

        {isMounted ? (
          <Chart options={options} series={series} type="area" height={390} />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};

export const Stage8OutputTrendChart = ({ trendData = [], timeframe = 'day' }) => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const hasData = Array.isArray(trendData) && trendData.length > 0;
  const categories = hasData
    ? trendData.map(t => t.label || t.time || '')
    : ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
  const passData = hasData ? trendData.map(t => Number(t.passed) || 0) : Array(10).fill(0);
  const failData = hasData ? trendData.map(t => Number(t.failed) || 0) : Array(10).fill(0);
  const dupData = hasData ? trendData.map(t => Number(t.duplicate) || 0) : Array(10).fill(0);

  const options = {
    chart: {
      type: 'bar',
      height: 320,
      stacked: false,
      toolbar: { show: false },
      fontFamily: 'Inter, sans-serif'
    },
    colors: ['#198754', '#dc3545', '#f59e0b'],
    plotOptions: {
      bar: {
        borderRadius: 4,
        columnWidth: '52%'
      }
    },
    dataLabels: { enabled: false },
    xaxis: {
      categories,
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { fontSize: '11px' } }
    },
    yaxis: {
      title: { text: 'Meters', style: { color: '#495057', fontSize: '12px' } },
      labels: { formatter: (val) => Math.round(val) }
    },
    grid: { borderColor: '#f1f1f1' },
    tooltip: { shared: true, intersect: false },
    legend: {
      position: 'top',
      horizontalAlign: 'right',
      fontSize: '12px'
    }
  };

  const series = [
    { name: 'Pass', data: passData },
    { name: 'Fail', data: failData },
    { name: 'Duplicate', data: dupData }
  ];

  return (
    <div className="card shadow-sm border-0 h-100">
      <div className="card-body p-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <div>
            <h5 className="mb-0 fw-bold text-dark">Production Output Trend</h5>
            <small className="text-muted">Stage 8 PVC Seal (Tag) output breakdown</small>
          </div>
          <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2.5 py-1 font-mono">
            {timeframe.toUpperCase()}
          </span>
        </div>
        {isMounted ? (
          <Chart options={options} series={series} type="bar" height={320} />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};

export const Stage8QualityDistributionChart = ({ stage8Summary = {} }) => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const passed = Number(stage8Summary.passCount) || 0;
  const failed = Number(stage8Summary.failCount) || 0;
  const duplicate = Number(stage8Summary.duplicateCount) || 0;
  const total = passed + failed + duplicate;

  const series = total > 0 ? [passed, failed, duplicate] : [0, 0, 0];

  const options = {
    chart: { type: 'donut', height: 320, fontFamily: 'Inter, sans-serif' },
    labels: ['Pass', 'Fail', 'Duplicate'],
    colors: ['#198754', '#dc3545', '#f59e0b'],
    legend: { position: 'bottom', fontSize: '12px' },
    dataLabels: { enabled: total > 0 },
    plotOptions: {
      pie: {
        donut: {
          size: '68%',
          labels: {
            show: true,
            total: {
              show: true,
              label: 'Stage 8',
              fontSize: '14px',
              fontWeight: 700,
              formatter: () => `${total}`
            }
          }
        }
      }
    }
  };

  return (
    <div className="card shadow-sm border-0 h-100">
      <div className="card-body p-4">
        <div className="mb-3">
          <h5 className="mb-0 fw-bold text-dark">Quality Distribution</h5>
          <small className="text-muted">Pass, Fail &amp; Duplicate breakdown for PVC Seal (Tag)</small>
        </div>
        {isMounted ? (
          <Chart options={options} series={series} type="donut" height={320} />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};

export const ProductionAreaOverviewChart = ({ trendData = [], timeframe = 'day' }) => {
  const [showingAll, setShowingAll] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    return () => setIsMounted(false);
  }, []);

  const hasData = Array.isArray(trendData) && trendData.length > 0;
  const categories = hasData
    ? trendData.map(t => t.label || t.time || '')
    : ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
  const totalSeries = hasData ? trendData.map(t => Number(t.total) || 0) : Array(10).fill(0);
  const passSeries = hasData ? trendData.map(t => Number(t.passed) || 0) : Array(10).fill(0);
  const failSeries = hasData ? trendData.map(t => Number(t.failed) || 0) : Array(10).fill(0);

  const options = {
    chart: {
      type: 'area',
      height: 390,
      zoom: { enabled: false },
      toolbar: { show: false }
    },
    colors: ['#6366f1', '#198754', '#dc3545'],
    stroke: { width: [2.5, 2.5, 2], curve: 'smooth' },
    markers: { size: 4, hover: { sizeOffset: 2 } },
    dataLabels: {
      enabled: true,
      style: { fontSize: '10.5px', fontFamily: 'Inter, sans-serif', fontWeight: 600 },
      background: {
        enabled: true,
        borderRadius: 4,
        padding: 3,
        borderWidth: 0,
        opacity: 0.95
      }
    },
    fill: {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        inverseColors: false,
        opacityFrom: 0.25,
        opacityTo: 0.03,
        stops: [20, 65, 100]
      }
    },
    xaxis: {
      categories,
      tickPlacement: 'on',
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: {
        style: { fontSize: '11px', fontFamily: 'Inter, sans-serif' }
      }
    },
    yaxis: {
      title: { text: 'Count', style: { color: '#495057', fontSize: '12px' } },
      labels: { formatter: (val) => Math.round(val) }
    },
    grid: { borderColor: '#f1f1f1' },
    tooltip: {
      shared: true,
      y: {
        formatter: (val) => `${val}`
      }
    },
    legend: {
      position: 'top',
      horizontalAlign: 'right',
      fontFamily: 'Inter, sans-serif',
      fontSize: '12px'
    }
  };

  const series = showingAll
    ? [
        { name: 'Total Count', data: totalSeries },
        { name: 'Pass Count', data: passSeries },
        { name: 'Fail Count', data: failSeries }
      ]
    : [
        { name: 'Total Count', data: totalSeries }
      ];

  const getTitle = () => {
    switch (timeframe) {
      case 'week': return 'Weekly Production Overview';
      case 'month': return 'Monthly Production Overview';
      case 'year': return 'Yearly Production Overview';
      default: return 'Daily Production Overview';
    }
  };

  return (
    <div className="card shadow-sm border-0">
      <div className="card-body p-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-3 gap-2">
          <div>
            <h5 className="mb-0 fw-bold text-dark">{getTitle()}</h5>
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm fw-medium"
              onClick={() => setShowingAll(prev => !prev)}
            >
              {showingAll ? 'Show Total Only' : 'Show Comparison'}
            </button>
          </div>
        </div>

        {isMounted ? (
          <Chart options={options} series={series} type="area" height={390} />
        ) : (
          <div className="text-center py-5 text-muted">Loading chart engine...</div>
        )}
      </div>
    </div>
  );
};
