import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { productionService, assignmentService, reportService, operatorService, stageManagementService } from '../../../services/apiServices';
import StatusBadge from '../../../components/common/StatusBadge/StatusBadge';
import { SkeletonCard, SkeletonTable, Pagination } from '../../../components/CommonComponents';

function DashboardSkeleton({ cards = 4, columns = 6 }) {
  return (
    <div className="space-y-4">
      <div className="row g-3 mb-4">
        {Array.from({ length: cards }).map((_, idx) => (
          <div key={idx} className="col-12 col-sm-6 col-xl-3">
            <SkeletonCard height="135px" />
          </div>
        ))}
      </div>
      <SkeletonTable rows={5} columns={columns} />
    </div>
  );
}
import StatCard from '../../../components/analysis/cards/StatCard';
import LowStockCard from '../../../components/analysis/cards/LowStockCard';
import TopProductsCard from '../../../components/analysis/cards/TopProductsCard';
import RecentSalesCard from '../../../components/analysis/cards/RecentSalesCard';
import SalesPurchaseChart from '../../../components/analysis/charts/SalesPurchaseChart';
import CustomerOverviewChart from '../../../components/analysis/charts/CustomerOverviewChart';
import {
  OperatorTrendChart,
  OperatorStageDistributionChart,
  Stage4AreaOverviewChart,
  Stage8AreaOverviewChart,
  Stage9AreaOverviewChart,
  ProductionAreaOverviewChart
} from '../../../components/analysis/charts/OperatorAnalyticsChart';
import { useAuth } from '../../../app/store';

export function AdminDashboardView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [execPage, setExecPage] = useState(1);
  const [execPageSize, setExecPageSize] = useState(10);
  const { products } = useAuth();

  useEffect(() => {
    productionService.getOverview().then(res => {
      setData(res);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  if (loading) return <DashboardSkeleton cards={4} columns={6} />;

  const stats = data?.stats || {};

  return (
    <>
      <div className="row">
        <div className="col-12">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
            <div>
              <h1 className="fs-3 mb-0 fw-bold">Dashboard</h1>
            </div>
            <Link to="/settings" className="btn btn-outline-primary btn-sm">
              <i className="ti ti-settings me-1"></i> System Settings
            </Link>
          </div>
        </div>
      </div>

      {/* Row 1: KPI Stat Cards */}
      <div className="row g-3 mb-3">
        <div className="col-lg-3 col-sm-6 col-12">
          <StatCard
            title="Total Meters"
            value={stats.totalMeters || 0}
            changeText={`${stats.inProduction || 0} currently in production`}
            variant="primary"
            icon="ti ti-cpu"
          />
        </div>
        <div className="col-lg-3 col-sm-6 col-12">
          <StatCard
            title="First Pass Yield"
            value={`${stats.yieldPercentage || 100}%`}
            changeText="Target limit ≥ 98.5%"
            variant="success"
            icon="ti ti-chart-line"
          />
        </div>
        <div className="col-lg-3 col-sm-6 col-12">
          <StatCard
            title="Passed / Completed"
            value={stats.passed || 0}
            changeText="Ready for packaging / dispatch"
            variant="info"
            icon="ti ti-check"
          />
        </div>
        <div className="col-lg-3 col-sm-6 col-12">
          <StatCard
            title="Rejected / Hold"
            value={(stats.failed || 0) + (stats.hold || 0) + (stats.rejected || 0)}
            changeText={`${stats.rejected || 0} rejected • ${stats.hold || 0} on hold`}
            variant="warning"
            icon="ti ti-alert-triangle"
          />
        </div>
      </div>

      {/* Row 2: Secondary Stat Cards */}
      <div className="row g-3 mb-3">
        <div className="col-lg-4 col-12">
          <div className="card h-100">
            <div className="card-body p-4">
              <div className="d-flex justify-content-between border-bottom pb-4 mb-3">
                <div>
                  <h3 className="fw-bold h4 mb-0">$25,458</h3>
                  <span className="text-secondary small">Total Profit</span>
                </div>
                <div>
                  <i className="ti ti-layers-subtract fs-1 text-primary"></i>
                </div>
              </div>
              <div className="d-flex justify-content-between align-items-center small">
                <div className="text-muted">
                  <span className="text-success fw-bold me-1">+35%</span> vs Last Month
                </div>
                <div>
                  <Link to="/reports" className="link-primary text-decoration-underline fw-medium">View</Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-4 col-12">
          <div className="card h-100">
            <div className="card-body p-4">
              <div className="d-flex justify-content-between border-bottom pb-4 mb-3">
                <div>
                  <h3 className="fw-bold h4 mb-0">$45,458</h3>
                  <span className="text-secondary small">Total Payment Returns</span>
                </div>
                <div>
                  <i className="ti ti-credit-card fs-1 text-danger"></i>
                </div>
              </div>
              <div className="d-flex justify-content-between align-items-center small">
                <div className="text-muted">
                  <span className="text-danger fw-bold me-1">-20%</span> vs Last Month
                </div>
                <div>
                  <Link to="/reports" className="link-primary text-decoration-underline fw-medium">View</Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-4 col-12">
          <div className="card h-100">
            <div className="card-body p-4">
              <div className="d-flex justify-content-between border-bottom pb-4 mb-3">
                <div>
                  <h3 className="fw-bold h4 mb-0">$34,458</h3>
                  <span className="text-secondary small">Total Expenses</span>
                </div>
                <div>
                  <i className="ti ti-cash-banknote fs-1 text-warning"></i>
                </div>
              </div>
              <div className="d-flex justify-content-between align-items-center small">
                <div className="text-muted">
                  <span className="text-warning fw-bold me-1">-20%</span> vs Last Month
                </div>
                <div>
                  <Link to="/reports" className="link-primary text-decoration-underline fw-medium">View</Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Main Charts */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-lg-6">
          <SalesPurchaseChart />
        </div>
        <div className="col-12 col-lg-6">
          <CustomerOverviewChart />
        </div>
      </div>

      {/* Row 4: Recent Execution Stream */}
      <div className="row mb-3">
        <div className="col-12">
          <div className="card shadow-sm border">
            <div className="card-header bg-white d-flex justify-content-between align-items-center px-4 py-3">
              <h4 className="mb-0 h5 fw-bold">Live Production Stage Execution Stream</h4>
              <Link to="/production" className="small text-primary text-decoration-underline fw-medium">View All Meters</Link>
            </div>
            <div className="table-responsive">
              <table className="table mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Meter No</th>
                    <th>Stage Name</th>
                    <th>Result Status</th>
                    <th>Operator ID</th>
                    <th>Execution Time</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.recentExecutions
                    ?.slice((execPage - 1) * execPageSize, execPage * execPageSize)
                    .map((e) => (
                      <tr key={e.id}>
                        <td className="fw-bold text-primary">{e.meter_no}</td>
                        <td>{e.stage_name}</td>
                        <td><StatusBadge status={e.status} /></td>
                        <td className="text-muted">{e.operator_id}</td>
                        <td className="text-secondary small">{new Date(e.created_at).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  {(!data?.recentExecutions || data.recentExecutions.length === 0) && (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">
                        <i className="ti ti-folder-off fs-4 d-block mb-1 text-secondary opacity-50"></i>
                        <span className="fw-semibold">Data not found</span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {(data?.recentExecutions?.length || 0) > 0 && (
              <Pagination
                currentPage={execPage}
                totalItems={data.recentExecutions.length}
                pageSize={execPageSize}
                onPageChange={setExecPage}
                onPageSizeChange={(newSize) => {
                  setExecPageSize(newSize);
                  setExecPage(1);
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Row 5: Product Widgets */}
      <div className="row g-3">
        <div className="col-lg-4">
          <TopProductsCard products={products} />
        </div>
        <div className="col-lg-4">
          <LowStockCard products={products} />
        </div>
        <div className="col-lg-4">
          <RecentSalesCard />
        </div>
      </div>
    </>
  );
}

function MinimalAnalyticsDashboardView() {
  const { user, selectedStageId } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState('day');
  const [stage9WorkForms, setStage9WorkForms] = useState([]);
  const [selectedWorkId, setSelectedWorkId] = useState('ALL');
  const [workFormsLoaded, setWorkFormsLoaded] = useState(false);

  const selectedStage = selectedStageId && selectedStageId !== 'all'
    ? String(selectedStageId)
    : (user?.stage_id ? String(user.stage_id) : 'ALL');
  const isStage9Selected = Number(selectedStage !== 'ALL' ? selectedStage : 0) === 9;

  useEffect(() => {
    if (!isStage9Selected) {
      setWorkFormsLoaded(true);
      return;
    }
    let mounted = true;
    stageManagementService.getForms({ stage_number: 9 })
      .then(res => {
        if (!mounted) return;
        const list = Array.isArray(res) ? res : (res?.forms || res?.data || []);
        setStage9WorkForms(list);
        const activeForm =
          list.find(f => Boolean(f.assigned_operator_id) && f.status !== 'DE-ACTIVE' && f.status !== 'COMPLETED') ||
          list.find(f => String(f.status || '').toUpperCase() === 'ACTIVE') ||
          list[0];
        if (activeForm?.form_id) {
          setSelectedWorkId(activeForm.form_id);
        }
        setWorkFormsLoaded(true);
      })
      .catch(() => {
        if (mounted) setWorkFormsLoaded(true);
      });
    return () => { mounted = false; };
  }, [isStage9Selected]);

  useEffect(() => {
    if (isStage9Selected && !workFormsLoaded) return;
    operatorService.getAnalytics({
      employee_id: 'ALL',
      timeframe,
      shift_name: 'ALL',
      stage_id: selectedStage,
      ...(isStage9Selected && selectedWorkId ? { work_id: selectedWorkId } : {})
    })
      .then(res => {
        const payload = res?.data || res;
        setAnalytics(payload);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to fetch supervisor analytics:', err);
        setLoading(false);
      });
  }, [timeframe, selectedStage, isStage9Selected, workFormsLoaded, selectedWorkId]);

  if (loading) return <DashboardSkeleton cards={4} columns={6} />;

  const summary = analytics?.summary || {};
  const activeStageNum = Number(selectedStage !== 'ALL' ? selectedStage : 0);
  const isStage4Dashboard = activeStageNum === 4;
  const isStage8Dashboard = activeStageNum === 8;
  const isStage9Dashboard = activeStageNum === 9;

  const renderKpiCards = () => {
    if (isStage4Dashboard) {
      const s4 = summary.stage4 || {};
      const totalCycles = s4.totalCycles ?? 0;
      const totalChannels = s4.totalChannels ?? 0;
      const passedChannels = s4.passedChannels ?? 0;
      const failedChannels = s4.failedChannels ?? 0;
      const printedCount = s4.printedCount ?? 0;
      const qrValidatedCount = s4.qrValidatedCount ?? 0;
      const s4Cards = [
        { title: 'Total Cycle Count', value: totalCycles, sub: `${timeframe.toUpperCase()} cycles`, icon: 'ti ti-repeat', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' },
        { title: 'Total Channel Count', value: totalChannels, sub: `${totalCycles} test cycles`, icon: 'ti ti-layout-grid', bg: 'bg-info-subtle', text: 'text-info', border: 'border-info-subtle' },
        { title: 'Pass Count', value: passedChannels, sub: `${totalChannels > 0 ? ((passedChannels / totalChannels) * 100).toFixed(1) : '100'}% pass rate`, icon: 'ti ti-circle-check', bg: 'bg-success-subtle', text: 'text-success', border: 'border-success-subtle' },
        { title: 'Channel Failed Count', value: failedChannels, sub: 'Failed / rejected', icon: 'ti ti-alert-circle', bg: 'bg-danger-subtle', text: 'text-danger', border: 'border-danger-subtle' },
        { title: 'Printed Count', value: printedCount, sub: `of ${totalChannels} channels`, icon: 'ti ti-printer', bg: 'bg-warning-subtle', text: 'text-warning-emphasis', border: 'border-warning-subtle' },
        { title: 'QR Validate Count', value: qrValidatedCount, sub: `of ${totalChannels} channels`, icon: 'ti ti-qrcode', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' }
      ];
      return (
        <div className="row row-cols-2 row-cols-md-3 row-cols-xl-6 g-2.5 mb-4">
          {s4Cards.map((card, i) => (
            <div className="col" key={i}>
              <div className="card p-3 bg-white shadow-xs rounded-4 h-100 border glass-card">
                <div className="d-flex align-items-center justify-content-between gap-2 h-100">
                  <div>
                    <div className="text-muted fw-semibold mb-1" style={{ fontSize: '11.5px', lineHeight: '1.25' }}>{card.title}</div>
                    <div className="fw-bold fs-4 text-dark font-mono lh-1">{card.value}</div>
                    <div className={`${card.text} fw-medium mt-1.5`} style={{ fontSize: '11px', lineHeight: '1.2' }}>{card.sub}</div>
                  </div>
                  <div className={`${card.bg} ${card.text} border ${card.border} rounded-3 d-flex align-items-center justify-content-center flex-shrink-0`} style={{ width: '36px', height: '36px' }}>
                    <i className={`${card.icon}`} style={{ fontSize: '18px' }}></i>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (isStage8Dashboard) {
      const s8 = summary.stage8 || {};
      const totalCount = s8.totalCount ?? summary.totalExecutions ?? 0;
      const passCount = s8.passCount ?? summary.passedCount ?? 0;
      const failCount = s8.failCount ?? summary.failedCount ?? 0;
      const duplicateCount = s8.duplicateCount ?? summary.duplicateCount ?? 0;
      const passRate = totalCount > 0 ? ((passCount / totalCount) * 100).toFixed(1) : '100.0';
      const s8Cards = [
        { title: 'Total Count', value: totalCount, sub: `${timeframe.toUpperCase()} scans`, icon: 'ti ti-sum', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' },
        { title: 'Pass Count', value: passCount, sub: `${passRate}% pass rate`, icon: 'ti ti-circle-check', bg: 'bg-success-subtle', text: 'text-success', border: 'border-success-subtle' },
        { title: 'Fail Count', value: failCount, sub: 'Failed / mismatched', icon: 'ti ti-circle-x', bg: 'bg-danger-subtle', text: 'text-danger', border: 'border-danger-subtle' },
        { title: 'Duplicate Count', value: duplicateCount, sub: 'Already saved in DB', icon: 'ti ti-alert-triangle', bg: 'bg-warning-subtle', text: 'text-warning-emphasis', border: 'border-warning-subtle' }
      ];
      return (
        <div className="row row-cols-2 row-cols-md-4 g-3 mb-4">
          {s8Cards.map((card, i) => (
            <div className="col" key={i}>
              <div className="card p-3 bg-white shadow-xs rounded-4 h-100 border glass-card">
                <div className="d-flex align-items-center justify-content-between gap-2 h-100">
                  <div>
                    <div className="text-muted fw-semibold mb-1" style={{ fontSize: '12px', lineHeight: '1.25' }}>{card.title}</div>
                    <div className="fw-bold fs-4 text-dark font-mono lh-1">{card.value}</div>
                    <div className={`${card.text} fw-medium mt-1.5`} style={{ fontSize: '11.5px', lineHeight: '1.2' }}>{card.sub}</div>
                  </div>
                  <div className={`${card.bg} ${card.text} border ${card.border} rounded-3 d-flex align-items-center justify-content-center flex-shrink-0`} style={{ width: '40px', height: '40px' }}>
                    <i className={`${card.icon}`} style={{ fontSize: '20px' }}></i>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (isStage9Dashboard) {
      const s9 = summary.stage9 || {};
      const totalCount = s9.totalCount ?? summary.totalExecutions ?? 0;
      const printedCount = s9.printedCount ?? 0;
      const pendingPrintCount = s9.pendingPrintCount ?? Math.max(0, totalCount - printedCount - (s9.failCount ?? summary.failedCount ?? 0));
      const failCount = s9.failCount ?? summary.failedCount ?? 0;
      const tfLabel = timeframe === 'day' ? 'TODAY' : timeframe.toUpperCase();
      const s9Cards = [
        { title: 'Total Count', value: totalCount, sub: `${tfLabel} meters`, icon: 'ti ti-sum', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' },
        { title: 'Total Print Count', value: printedCount, sub: `of ${totalCount} meters`, icon: 'ti ti-printer', bg: 'bg-info-subtle', text: 'text-info', border: 'border-info-subtle' },
        { title: 'Pending Print', value: pendingPrintCount, sub: 'Awaiting laser print', icon: 'ti ti-clock', bg: 'bg-warning-subtle', text: 'text-warning-emphasis', border: 'border-warning-subtle' },
        { title: 'Fail Count', value: failCount, sub: 'Failed / rejected', icon: 'ti ti-circle-x', bg: 'bg-danger-subtle', text: 'text-danger', border: 'border-danger-subtle' }
      ];
      return (
        <div className="row row-cols-2 row-cols-md-4 g-3 mb-4">
          {s9Cards.map((card, i) => (
            <div className="col" key={i}>
              <div className="card p-3 bg-white shadow-xs rounded-4 h-100 border glass-card">
                <div className="d-flex align-items-center justify-content-between gap-2 h-100">
                  <div>
                    <div className="text-muted fw-semibold mb-1" style={{ fontSize: '11.5px', lineHeight: '1.25' }}>{card.title}</div>
                    <div className="fw-bold fs-4 text-dark font-mono lh-1">{card.value}</div>
                    <div className={`${card.text} fw-medium mt-1.5`} style={{ fontSize: '11px', lineHeight: '1.2' }}>{card.sub}</div>
                  </div>
                  <div className={`${card.bg} ${card.text} border ${card.border} rounded-3 d-flex align-items-center justify-content-center flex-shrink-0`} style={{ width: '36px', height: '36px' }}>
                    <i className={`${card.icon}`} style={{ fontSize: '18px' }}></i>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    const totalCount = summary.totalExecutions ?? 0;
    const passCount = summary.passedCount ?? 0;
    const failCount = summary.failedCount ?? 0;
    const holdCount = summary.holdCount ?? 0;
    const distinctMeters = summary.distinctMeters ?? 0;
    const passRate = totalCount > 0 ? ((passCount / totalCount) * 100).toFixed(1) : '100.0';
    const generalCards = [
      { title: 'Total Count', value: totalCount, sub: `${timeframe.toUpperCase()} tests`, icon: 'ti ti-sum', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' },
      { title: 'Pass Count', value: passCount, sub: `${passRate}% pass rate`, icon: 'ti ti-circle-check', bg: 'bg-success-subtle', text: 'text-success', border: 'border-success-subtle' },
      { title: 'Distinct Meters', value: distinctMeters, sub: 'Unique meters tested', icon: 'ti ti-cpu', bg: 'bg-info-subtle', text: 'text-info', border: 'border-info-subtle' },
      { title: 'Hold / Pending', value: holdCount, sub: 'Awaiting clearance', icon: 'ti ti-clock', bg: 'bg-warning-subtle', text: 'text-warning-emphasis', border: 'border-warning-subtle' },
      { title: 'Fail Count', value: failCount, sub: 'Failed / rejected', icon: 'ti ti-circle-x', bg: 'bg-danger-subtle', text: 'text-danger', border: 'border-danger-subtle' }
    ];
    return (
      <div className="row row-cols-2 row-cols-md-3 row-cols-xl-5 g-2.5 mb-4">
        {generalCards.map((card, i) => (
          <div className="col" key={i}>
            <div className="card p-3 bg-white shadow-xs rounded-4 h-100 border glass-card">
              <div className="d-flex align-items-center justify-content-between gap-2 h-100">
                <div>
                  <div className="text-muted fw-semibold mb-1" style={{ fontSize: '11.5px', lineHeight: '1.25' }}>{card.title}</div>
                  <div className="fw-bold fs-4 text-dark font-mono lh-1">{card.value}</div>
                  <div className={`${card.text} fw-medium mt-1.5`} style={{ fontSize: '11px', lineHeight: '1.2' }}>{card.sub}</div>
                </div>
                <div className={`${card.bg} ${card.text} border ${card.border} rounded-3 d-flex align-items-center justify-content-center flex-shrink-0`} style={{ width: '36px', height: '36px' }}>
                  <i className={`${card.icon}`} style={{ fontSize: '18px' }}></i>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div>
          <h3 className="fs-4 fw-bold text-dark mb-0">Analytics &amp; Production Reports</h3>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          {isStage9Dashboard && (
            <div className="d-flex align-items-center gap-2 flex-nowrap">
              <span className="small text-secondary fw-semibold text-nowrap">Work ID:</span>
              <select
                className="form-select form-select-sm bg-white fw-semibold"
                value={selectedWorkId}
                onChange={(e) => setSelectedWorkId(e.target.value)}
                style={{ minWidth: '175px' }}
              >
                <option value="ALL">All Work IDs</option>
                {stage9WorkForms.map(f => (
                  <option key={f.form_id} value={f.form_id}>
                    {f.form_id}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="btn-group btn-group-sm bg-white border rounded-2 p-0.5 shadow-2xs" role="group">
            {(isStage9Dashboard
              ? [
                  { key: 'day', label: 'Today' },
                  { key: 'week', label: 'Weekly' },
                  { key: 'month', label: 'Monthly' },
                  { key: 'year', label: 'Yearly' }
                ]
              : [
                  { key: 'day', label: 'DAILY' },
                  { key: 'week', label: 'WEEKLY' },
                  { key: 'month', label: 'MONTHLY' },
                  { key: 'year', label: 'YEARLY' }
                ]
            ).map(t => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTimeframe(t.key)}
                className={`btn px-3 py-1.5 fw-bold ${timeframe === t.key ? 'btn-primary text-white' : 'btn-light bg-white text-dark border-0'}`}
                style={{ fontSize: '12px' }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {renderKpiCards()}

      <div className="row g-3 mb-4">
        <div className="col-12">
          {isStage4Dashboard ? (
            <Stage4AreaOverviewChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          ) : isStage8Dashboard ? (
            <Stage8AreaOverviewChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          ) : isStage9Dashboard ? (
            <Stage9AreaOverviewChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          ) : (
            <ProductionAreaOverviewChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          )}
        </div>
      </div>
    </>
  );
}

export function SupervisorDashboardView() {
  return <MinimalAnalyticsDashboardView />;
}

export function OperatorDashboardView() {
  const { user, selectedStageId } = useAuth();
  const [assignments, setAssignments] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stagePage, setStagePage] = useState(1);
  const [stagePageSize, setStagePageSize] = useState(10);
  const [shiftPage, setShiftPage] = useState(1);
  const [shiftPageSize, setShiftPageSize] = useState(10);
  const [opExecPage, setOpExecPage] = useState(1);
  const [opExecPageSize, setOpExecPageSize] = useState(10);

  // Filters
  const [timeframe, setTimeframe] = useState('day'); // 'shift', 'day', 'week', 'month', 'year'
  const [selectedShift, setSelectedShift] = useState('ALL');
  const [selectedOperator, setSelectedOperator] = useState(user?.employee_id || 'ALL');
  const [selectedStage, setSelectedStage] = useState(() => {
    if (selectedStageId && selectedStageId !== 'all') return String(selectedStageId);
    if (user?.stage_id) return String(user.stage_id);
    return 'ALL';
  });
  const [stage9WorkForms, setStage9WorkForms] = useState([]);
  const [selectedWorkId, setSelectedWorkId] = useState('ALL');
  const [workFormsLoaded, setWorkFormsLoaded] = useState(false);

  useEffect(() => {
    if (selectedStageId && selectedStageId !== 'all') {
      setSelectedStage(String(selectedStageId));
    }
  }, [selectedStageId]);

  const activeStageNumForQuery = Number(
    selectedStageId && selectedStageId !== 'all'
      ? selectedStageId
      : (selectedStage !== 'ALL' ? selectedStage : user?.stage_id)
  );
  const isStage9Selected = activeStageNumForQuery === 9;

  useEffect(() => {
    if (!isStage9Selected) {
      setWorkFormsLoaded(true);
      return;
    }
    let mounted = true;
    stageManagementService.getForms({ stage_number: 9 })
      .then(res => {
        if (!mounted) return;
        const list = Array.isArray(res) ? res : (res?.forms || res?.data || []);
        setStage9WorkForms(list);
        const activeForm =
          list.find(f => Boolean(f.assigned_operator_id) && f.status !== 'DE-ACTIVE' && f.status !== 'COMPLETED') ||
          list.find(f => String(f.status || '').toUpperCase() === 'ACTIVE') ||
          list[0];
        if (activeForm?.form_id) {
          setSelectedWorkId(activeForm.form_id);
        }
        setWorkFormsLoaded(true);
      })
      .catch(() => {
        if (mounted) setWorkFormsLoaded(true);
      });
    return () => { mounted = false; };
  }, [isStage9Selected]);

  // Load Assignments & Auto-Select Assigned Stage
  useEffect(() => {
    assignmentService.getAssignments()
      .then(res => {
        const list = res.assignments || res.data || [];
        setAssignments(list);
        if ((!selectedStageId || selectedStageId === 'all') && list.length > 0 && list[0].stage_id) {
          setSelectedStage(String(list[0].stage_id));
        }
      })
      .catch(err => console.error(err));
  }, [selectedStageId]);

  // Fetch Operator Analytics when filters change
  useEffect(() => {
    if (isStage9Selected && !workFormsLoaded) return;
    operatorService.getAnalytics({
      employee_id: isStage9Selected ? 'ALL' : selectedOperator,
      timeframe,
      shift_name: selectedShift,
      stage_id: selectedStage,
      ...(isStage9Selected ? { role_type: 'OPERATOR' } : {}),
      ...(isStage9Selected && selectedWorkId ? { work_id: selectedWorkId } : {})
    })
      .then(res => {
        const payload = res?.data || res;
        setAnalytics(payload);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to fetch operator analytics:', err);
        setLoading(false);
      });
  }, [timeframe, selectedShift, selectedOperator, selectedStage, isStage9Selected, workFormsLoaded, selectedWorkId]);

  if (loading) return <DashboardSkeleton cards={4} columns={7} />;

  const summary = analytics?.summary || {};
  const opInfo = analytics?.operator || {};
  const currentShift = opInfo?.currentShift || {};
  const activeStageNum = Number(selectedStageId && selectedStageId !== 'all' ? selectedStageId : (selectedStage !== 'ALL' ? selectedStage : user?.stage_id));
  const isStage4Dashboard = activeStageNum === 4;
  const isStage8Dashboard = activeStageNum === 8;
  const isStage9Dashboard = activeStageNum === 9;
  const isMinimalOperatorDashboard = isStage4Dashboard || isStage8Dashboard || isStage9Dashboard;

  return (
    <>
      {!isMinimalOperatorDashboard && (
        <>
          {/* 1. Header & Controls */}
          <div className="row mb-4">
            <div className="col-12">
              <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 bg-white p-4 rounded-3 shadow-sm border">
                <div>
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <h1 className="fs-3 mb-0 fw-bold">Operator Workstation & Analytics</h1>
                    <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1 font-mono text-xs">
                      {user?.employee_id || opInfo.employee_id || 'OPERATOR'}
                    </span>
                  </div>
                  <p className="text-secondary mb-0 small">
                    Operator: <strong className="text-dark me-2">{user?.name || opInfo.name || 'Operator'}</strong> &bull;
                    Active Shift: <span className="badge bg-light text-primary border ms-1">{currentShift.shift_name || 'General Shift'} ({currentShift.shift_time || '09:00 AM - 06:00 PM'})</span>
                  </p>
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2">
                  <Link to="/stages/execute" className="btn btn-primary btn-sm">
                    <i className="ti ti-tools me-1"></i> Launch Test Execution
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Timeframe & Filter Toolbar for Data Analysts */}
          <div className="card shadow-sm border-0 mb-4">
            <div className="card-body p-3 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 bg-light rounded-3">
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <i className="ti ti-filter text-primary fs-5"></i>
                <span className="fw-bold text-dark small me-2">Analytics Filters:</span>

                {/* Timeframe Selector Buttons */}
                <div className="btn-group btn-group-sm" role="group">
                  {[
                    { key: 'shift', label: 'Shift-wise' },
                    { key: 'day', label: 'Day' },
                    { key: 'week', label: 'Week' },
                    { key: 'month', label: 'Month' },
                    { key: 'year', label: 'Year' }
                  ].map(t => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setTimeframe(t.key)}
                      className={`btn ${timeframe === t.key ? 'btn-primary fw-bold' : 'btn-outline-secondary bg-white'}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2">
                {/* Assigned Stage Display (Read-Only) */}
                <div className="d-flex align-items-center gap-1">
                  <span className="small text-secondary fw-medium">Stage:</span>
                  <span className="badge bg-primary text-white border border-primary px-2.5 py-1.5 fw-bold text-xs d-flex align-items-center gap-1 shadow-sm">
                    <i className="ti ti-cpu text-white fs-6"></i>
                    {user?.assigned_stage || (user?.stage_id ? `Stage ${user.stage_id}` : (selectedStage !== 'ALL' ? `Stage ${selectedStage}` : 'All Stages'))}
                  </span>
                </div>

                {/* Shift Filter Dropdown */}
                <div className="d-flex align-items-center gap-1">
                  <span className="small text-secondary fw-medium">Shift:</span>
                  <select
                    className="form-select form-select-sm bg-white"
                    value={selectedShift}
                    onChange={(e) => setSelectedShift(e.target.value)}
                    style={{ minWidth: '140px' }}
                  >
                    <option value="ALL">All Shifts</option>
                    {analytics?.availableShifts?.map(s => (
                      <option key={s.id} value={s.shift_name}>{s.shift_name}</option>
                    ))}
                  </select>
                </div>

                {/* Logged-In Operator Display (Read-Only) */}
                <div className="d-flex align-items-center gap-1">
                  <span className="small text-secondary fw-medium">Operator:</span>
                  <span className="badge bg-white text-dark border px-2 py-1.5 fw-bold font-mono text-xs d-flex align-items-center gap-1 shadow-sm">
                    <i className="ti ti-user-check text-primary fs-6"></i>
                    {user?.employee_id || opInfo.employee_id || 'OPERATOR'} ({user?.name || opInfo.name || 'Operator'})
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {isMinimalOperatorDashboard && (
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
          <div>
            <h3 className="fs-4 fw-bold text-dark mb-0">Analytics & Production Reports</h3>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2">
            {isStage9Dashboard && (
              <div className="d-flex align-items-center gap-2 flex-nowrap">
                <span className="small text-secondary fw-semibold text-nowrap">Work ID:</span>
                <select
                  className="form-select form-select-sm bg-white fw-semibold"
                  value={selectedWorkId}
                  onChange={(e) => setSelectedWorkId(e.target.value)}
                  style={{ minWidth: '175px' }}
                >
                  <option value="ALL">All Work IDs</option>
                  {stage9WorkForms.map(f => (
                    <option key={f.form_id} value={f.form_id}>
                      {f.form_id}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="btn-group btn-group-sm bg-white border rounded-2 p-0.5 shadow-2xs" role="group">
              {(isStage9Dashboard
                ? [
                    { key: 'day', label: 'Today' },
                    { key: 'week', label: 'Weekly' },
                    { key: 'month', label: 'Monthly' },
                    { key: 'year', label: 'Yearly' }
                  ]
                : [
                    { key: 'day', label: 'DAILY' },
                    { key: 'week', label: 'WEEKLY' },
                    { key: 'month', label: 'MONTHLY' },
                    { key: 'year', label: 'YEARLY' }
                  ]
              ).map(t => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTimeframe(t.key)}
                  className={`btn px-3 py-1.5 fw-bold ${timeframe === t.key ? 'btn-primary text-white' : 'btn-light bg-white text-dark border-0'}`}
                  style={{ fontSize: '12px' }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. KPI Summary Cards */}
      {isStage4Dashboard ? (() => {
        const s4 = summary.stage4 || {};
        const totalCycles = s4.totalCycles ?? 0;
        const totalChannels = s4.totalChannels ?? 0;
        const passedChannels = s4.passedChannels ?? 0;
        const failedChannels = s4.failedChannels ?? 0;
        const printedCount = s4.printedCount ?? 0;
        const qrValidatedCount = s4.qrValidatedCount ?? 0;
        const s4Cards = [
          { title: 'Total Cycle Count', value: totalCycles, sub: `${timeframe.toUpperCase()} cycles`, icon: 'ti ti-repeat', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' },
          { title: 'Total Channel Count', value: totalChannels, sub: `${totalCycles} test cycles`, icon: 'ti ti-layout-grid', bg: 'bg-info-subtle', text: 'text-info', border: 'border-info-subtle' },
          { title: 'Pass Count', value: passedChannels, sub: `${totalChannels > 0 ? ((passedChannels / totalChannels) * 100).toFixed(1) : '100'}% pass rate`, icon: 'ti ti-circle-check', bg: 'bg-success-subtle', text: 'text-success', border: 'border-success-subtle' },
          { title: 'Channel Failed Count', value: failedChannels, sub: 'Failed / rejected', icon: 'ti ti-alert-circle', bg: 'bg-danger-subtle', text: 'text-danger', border: 'border-danger-subtle' },
          { title: 'Printed Count', value: printedCount, sub: `of ${totalChannels} channels`, icon: 'ti ti-printer', bg: 'bg-warning-subtle', text: 'text-warning-emphasis', border: 'border-warning-subtle' },
          { title: 'QR Validate Count', value: qrValidatedCount, sub: `of ${totalChannels} channels`, icon: 'ti ti-qrcode', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' }
        ];
        return (
          <div className="row row-cols-2 row-cols-md-3 row-cols-xl-6 g-2.5 mb-4">
            {s4Cards.map((card, i) => (
              <div className="col" key={i}>
                <div className="card p-3 bg-white shadow-xs rounded-4 h-100 border glass-card">
                  <div className="d-flex align-items-center justify-content-between gap-2 h-100">
                    <div>
                      <div className="text-muted fw-semibold mb-1" style={{ fontSize: '11.5px', lineHeight: '1.25' }}>
                        {card.title}
                      </div>
                      <div className="fw-bold fs-4 text-dark font-mono lh-1">{card.value}</div>
                      <div className={`${card.text} fw-medium mt-1.5`} style={{ fontSize: '11px', lineHeight: '1.2' }}>
                        {card.sub}
                      </div>
                    </div>
                    <div
                      className={`${card.bg} ${card.text} border ${card.border} rounded-3 d-flex align-items-center justify-content-center flex-shrink-0`}
                      style={{ width: '36px', height: '36px' }}
                    >
                      <i className={`${card.icon}`} style={{ fontSize: '18px' }}></i>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        );
      })() : isStage8Dashboard ? (() => {
        const s8 = summary.stage8 || {};
        const totalCount = s8.totalCount ?? summary.totalExecutions ?? 0;
        const passCount = s8.passCount ?? summary.passedCount ?? 0;
        const failCount = s8.failCount ?? summary.failedCount ?? 0;
        const duplicateCount = s8.duplicateCount ?? summary.duplicateCount ?? 0;
        const passRate = totalCount > 0 ? ((passCount / totalCount) * 100).toFixed(1) : '100.0';
        const s8Cards = [
          { title: 'Total Count', value: totalCount, sub: `${timeframe.toUpperCase()} scans`, icon: 'ti ti-sum', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' },
          { title: 'Pass Count', value: passCount, sub: `${passRate}% pass rate`, icon: 'ti ti-circle-check', bg: 'bg-success-subtle', text: 'text-success', border: 'border-success-subtle' },
          { title: 'Fail Count', value: failCount, sub: 'Failed / mismatched', icon: 'ti ti-circle-x', bg: 'bg-danger-subtle', text: 'text-danger', border: 'border-danger-subtle' },
          { title: 'Duplicate Count', value: duplicateCount, sub: 'Already saved in DB', icon: 'ti ti-alert-triangle', bg: 'bg-warning-subtle', text: 'text-warning-emphasis', border: 'border-warning-subtle' }
        ];
        return (
          <div className="row row-cols-2 row-cols-md-4 g-3 mb-4">
            {s8Cards.map((card, i) => (
              <div className="col" key={i}>
                <div className="card p-3 bg-white shadow-xs rounded-4 h-100 border glass-card">
                  <div className="d-flex align-items-center justify-content-between gap-2 h-100">
                    <div>
                      <div className="text-muted fw-semibold mb-1" style={{ fontSize: '12px', lineHeight: '1.25' }}>
                        {card.title}
                      </div>
                      <div className="fw-bold fs-4 text-dark font-mono lh-1">{card.value}</div>
                      <div className={`${card.text} fw-medium mt-1.5`} style={{ fontSize: '11.5px', lineHeight: '1.2' }}>
                        {card.sub}
                      </div>
                    </div>
                    <div
                      className={`${card.bg} ${card.text} border ${card.border} rounded-3 d-flex align-items-center justify-content-center flex-shrink-0`}
                      style={{ width: '40px', height: '40px' }}
                    >
                      <i className={`${card.icon}`} style={{ fontSize: '20px' }}></i>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        );
      })() : isStage9Dashboard ? (() => {
        const s9 = summary.stage9 || {};
        const totalCount = s9.totalCount ?? summary.totalExecutions ?? 0;
        const printedCount = s9.printedCount ?? 0;
        const pendingPrintCount = s9.pendingPrintCount ?? Math.max(0, totalCount - printedCount - (s9.failCount ?? summary.failedCount ?? 0));
        const failCount = s9.failCount ?? summary.failedCount ?? 0;
        const tfLabel = timeframe === 'day' ? 'TODAY' : timeframe.toUpperCase();
        const s9Cards = [
          { title: 'Total Count', value: totalCount, sub: `${tfLabel} meters`, icon: 'ti ti-sum', bg: 'bg-primary-subtle', text: 'text-primary', border: 'border-primary-subtle' },
          { title: 'Total Print Count', value: printedCount, sub: `of ${totalCount} meters`, icon: 'ti ti-printer', bg: 'bg-info-subtle', text: 'text-info', border: 'border-info-subtle' },
          { title: 'Pending Print', value: pendingPrintCount, sub: 'Awaiting laser print', icon: 'ti ti-clock', bg: 'bg-warning-subtle', text: 'text-warning-emphasis', border: 'border-warning-subtle' },
          { title: 'Fail Count', value: failCount, sub: 'Failed / rejected', icon: 'ti ti-circle-x', bg: 'bg-danger-subtle', text: 'text-danger', border: 'border-danger-subtle' }
        ];
        return (
          <div className="row row-cols-2 row-cols-md-4 g-3 mb-4">
            {s9Cards.map((card, i) => (
              <div className="col" key={i}>
                <div className="card p-3 bg-white shadow-xs rounded-4 h-100 border glass-card">
                  <div className="d-flex align-items-center justify-content-between gap-2 h-100">
                    <div>
                      <div className="text-muted fw-semibold mb-1" style={{ fontSize: '11.5px', lineHeight: '1.25' }}>
                        {card.title}
                      </div>
                      <div className="fw-bold fs-4 text-dark font-mono lh-1">{card.value}</div>
                      <div className={`${card.text} fw-medium mt-1.5`} style={{ fontSize: '11px', lineHeight: '1.2' }}>
                        {card.sub}
                      </div>
                    </div>
                    <div
                      className={`${card.bg} ${card.text} border ${card.border} rounded-3 d-flex align-items-center justify-content-center flex-shrink-0`}
                      style={{ width: '36px', height: '36px' }}
                    >
                      <i className={`${card.icon}`} style={{ fontSize: '18px' }}></i>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        );
      })() : (
        <div className="row g-3 mb-4">
          <div className="col-lg-3 col-sm-6 col-12">
            <StatCard
              title="Total Work Done"
              value={summary.totalExecutions || 0}
              changeText={`Recorded across ${timeframe.toUpperCase()}`}
              variant="primary"
              icon="ti ti-assembly"
            />
          </div>
          <div className="col-lg-3 col-sm-6 col-12">
            <StatCard
              title="First Pass Yield (FPY)"
              value={`${summary.yieldPercentage || 100}%`}
              changeText="Target limit ≥ 98.5%"
              variant="success"
              icon="ti ti-chart-dots"
            />
          </div>
          <div className="col-lg-3 col-sm-6 col-12">
            <StatCard
              title="Passed vs Rejections"
              value={`${summary.passedCount || 0} Pass`}
              changeText={`${summary.failedCount || 0} Failed • ${summary.holdCount || 0} Hold`}
              variant="info"
              icon="ti ti-circle-check"
            />
          </div>
          <div className="col-lg-3 col-sm-6 col-12">
            <StatCard
              title="Avg Testing Cycle Time"
              value={`${summary.avgCycleTimeSec || 42} sec`}
              changeText={`${summary.distinctMeters || 0} distinct meters handled`}
              variant="warning"
              icon="ti ti-clock-check"
            />
          </div>
        </div>
      )}

      {/* 4. Analytics Charts Section */}
      {isStage4Dashboard ? (
        <div className="row g-3 mb-4">
          <div className="col-12">
            <Stage4AreaOverviewChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          </div>
        </div>
      ) : isStage8Dashboard ? (
        <div className="row g-3 mb-4">
          <div className="col-12">
            <Stage8AreaOverviewChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          </div>
        </div>
      ) : isStage9Dashboard ? (
        <div className="row g-3 mb-4">
          <div className="col-12">
            <Stage9AreaOverviewChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          </div>
        </div>
      ) : (
        <div className="row g-3 mb-4">
          <div className="col-12 col-lg-8">
            <OperatorTrendChart trendData={analytics?.trendData || []} timeframe={timeframe} />
          </div>
          <div className="col-12 col-lg-4">
            <OperatorStageDistributionChart stageBreakdown={analytics?.stageBreakdown || []} />
          </div>
        </div>
      )}

      {/* 5-8. Production Stage Work, Shift-Wise Performance, Assigned Stages & Execution History (Hidden on Stage 4 & Stage 8 Dashboard) */}
      {!isMinimalOperatorDashboard && (
        <>
          {/* 5. Production Stage Work & Quality Performance Breakdown Table */}
          <div className="row mb-4">
            <div className="col-12">
              <div className="card shadow-xs border table-card">
                <div className="card-header bg-white px-3 px-sm-4 py-3 d-flex justify-content-between align-items-center flex-wrap gap-2 border-bottom">
                  <div>
                    <h4 className="mb-0 h5 fw-bold text-dark">Production Stage Work & Quality Analysis</h4>
                    <small className="text-secondary">Stage-by-stage testing workload, pass/fail yields, and cycle times for selected timeframe</small>
                  </div>
                  <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-3 py-1 font-mono">
                    {timeframe.toUpperCase()} ANALYTICS
                  </span>
                </div>
                <div className="table-responsive">
                  <table className="table mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Stage</th>
                        <th>Stage Name</th>
                        <th>Line / Station</th>
                        <th>Work Completed</th>
                        <th>Passed Tests</th>
                        <th>Failed / Re-tests</th>
                        <th>Yield Rate (%)</th>
                        <th>Avg Cycle Time</th>
                        <th>Quality Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics?.stageBreakdown
                        ?.slice((stagePage - 1) * stagePageSize, stagePage * stagePageSize)
                        .map(stg => (
                          <tr key={stg.stage_id}>
                            <td>
                              <span className="badge bg-primary text-white fw-bold px-2 py-1">
                                Stage {stg.stage_id}
                              </span>
                            </td>
                            <td className="fw-bold text-dark">{stg.stage_name}</td>
                            <td className="text-muted small">{stg.line_type || 'Main Assembly Line'}</td>
                            <td className="fw-bold text-primary">{stg.total} tests</td>
                            <td className="text-success fw-bold">{stg.passed}</td>
                            <td className="text-danger">{stg.failed}</td>
                            <td>
                              <span className={`badge ${stg.yieldPct >= 98 ? 'bg-success' : stg.yieldPct >= 95 ? 'bg-warning text-dark' : 'bg-danger'}`}>
                                {stg.yieldPct}%
                              </span>
                            </td>
                            <td className="font-mono text-muted small">{stg.avgCycleTimeSec}s</td>
                            <td>
                              <span className={`badge ${stg.status === 'EXCELLENT' ? 'bg-success-subtle text-success border border-success-subtle' : stg.status === 'GOOD' ? 'bg-info-subtle text-info border border-info-subtle' : 'bg-warning-subtle text-warning border border-warning-subtle'}`}>
                                {stg.status}
                              </span>
                            </td>
                            <td>
                              <Link to={`/stages/execute?stage=${stg.stage_id}`} className="btn btn-sm btn-outline-primary">
                                <i className="ti ti-playstation me-1"></i> Test
                              </Link>
                            </td>
                          </tr>
                        ))}
                      {(!analytics?.stageBreakdown || analytics.stageBreakdown.length === 0) && (
                        <tr>
                          <td colSpan="10" className="text-center py-4 text-muted">No stage analysis records found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {(analytics?.stageBreakdown?.length || 0) > 0 && (
                  <Pagination
                    currentPage={stagePage}
                    totalItems={analytics.stageBreakdown.length}
                    pageSize={stagePageSize}
                    onPageChange={setStagePage}
                    onPageSizeChange={(newSize) => {
                      setStagePageSize(newSize);
                      setStagePage(1);
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* 6. Shift-Wise Operator Performance Analysis Table */}
          <div className="row mb-4">
            <div className="col-12">
              <div className="card shadow-sm border">
                <div className="card-header bg-white px-4 py-3 d-flex justify-content-between align-items-center border-bottom">
                  <div>
                    <h4 className="mb-0 h5 fw-bold text-dark">Shift-Wise Operator Work Performance Analysis</h4>
                    <small className="text-secondary">Comparing total tests, pass rate, and rejections across shift schedules</small>
                  </div>
                  <span className="badge bg-light text-dark border">
                    <i className="ti ti-clock me-1 text-primary"></i>Active Shift: {currentShift.shift_name || 'General Shift'}
                  </span>
                </div>
                <div className="table-responsive">
                  <table className="table mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Shift Name</th>
                        <th>Schedule Time</th>
                        <th>Duration</th>
                        <th>Work Completed</th>
                        <th>Passed Tests</th>
                        <th>Failed / Re-tested</th>
                        <th>Yield Rate (%)</th>
                        <th>Shift Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics?.shiftBreakdown
                        ?.slice((shiftPage - 1) * shiftPageSize, shiftPage * shiftPageSize)
                        .map(s => {
                          const isActive = s.shift_name === currentShift.shift_name;
                          return (
                            <tr key={s.shift_id} className={isActive ? 'table-primary-subtle fw-semibold' : ''}>
                              <td>
                                <div className="d-flex align-items-center gap-2">
                                  <i className="ti ti-clock-play text-primary"></i>
                                  <span className="fw-bold">{s.shift_name}</span>
                                </div>
                              </td>
                              <td className="font-mono text-muted small">{s.shift_time}</td>
                              <td>{s.duration_hours} hrs</td>
                              <td className="fw-bold text-primary">{s.total} tests</td>
                              <td className="text-success fw-bold">{s.passed}</td>
                              <td className="text-danger">{s.failed}</td>
                              <td>
                                <span className={`badge ${s.yieldPct >= 98 ? 'bg-success' : s.yieldPct >= 95 ? 'bg-warning text-dark' : 'bg-danger'}`}>
                                  {s.yieldPct}%
                                </span>
                              </td>
                              <td>
                                {isActive ? (
                                  <span className="badge bg-success-subtle text-success border border-success-subtle">
                                    <i className="ti ti-circle-filled fs-6 me-1"></i> ACTIVE SHIFT
                                  </span>
                                ) : (
                                  <span className="badge bg-light text-secondary border">SCHEDULED</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      {(!analytics?.shiftBreakdown || analytics.shiftBreakdown.length === 0) && (
                        <tr>
                          <td colSpan="8" className="text-center py-4 text-muted">No shift data found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {(analytics?.shiftBreakdown?.length || 0) > 0 && (
                  <Pagination
                    currentPage={shiftPage}
                    totalItems={analytics.shiftBreakdown.length}
                    pageSize={shiftPageSize}
                    onPageChange={setShiftPage}
                    onPageSizeChange={(newSize) => {
                      setShiftPageSize(newSize);
                      setShiftPage(1);
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* 7. Assigned Testing Stages */}
          <div className="row mb-4">
            <div className="col-12">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h4 className="h5 fw-bold mb-0 text-dark">My Assigned Production Testing Stages</h4>
                <span className="badge bg-light text-secondary border">{assignments.length} Stages Assigned</span>
              </div>
              <div className="row g-3">
                {assignments.map(a => (
                  <div key={a.id} className="col-lg-4 col-md-6 col-12">
                    <div className="card shadow-sm border-start border-4 border-primary h-100">
                      <div className="card-body p-4">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <span className="badge bg-light text-dark border">{a.station_id}</span>
                          <StatusBadge status={a.status} />
                        </div>
                        <h5 className="fw-bold mb-1">{a.stage_name}</h5>
                        <p className="text-muted small mb-3">Supervisor: {a.assigned_by}</p>
                        <Link to={`/stages/execute?stage=${a.stage_id}`} className="btn btn-primary btn-sm w-100">
                          <i className="ti ti-playstation me-1"></i> Start Testing Stage {a.stage_id}
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
                {assignments.length === 0 && (
                  <div className="col-12 text-center py-4 text-muted card shadow-sm">
                    <i className="ti ti-info-circle fs-2 d-block mb-2 text-primary"></i>
                    No testing stages currently assigned to your Employee ID. Contact your line supervisor.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 8. Live Test Execution History Log Stream */}
          <div className="row">
            <div className="col-12">
              <div className="card shadow-xs border table-card">
                <div className="card-header bg-white px-3 px-sm-4 py-3 d-flex justify-content-between align-items-center flex-wrap gap-2 border-bottom">
                  <h4 className="mb-0 h5 fw-bold text-dark">Recent Stage Test Execution History Log</h4>
                  <Link to="/production" className="small text-primary text-decoration-underline fw-medium">View All Production Logs</Link>
                </div>
                <div className="table-responsive">
                  <table className="table mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Meter No</th>
                        <th>Stage Name</th>
                        <th>Result Status</th>
                        <th>Operator ID</th>
                        <th>Execution Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics?.recentExecutions
                        ?.slice((opExecPage - 1) * opExecPageSize, opExecPage * opExecPageSize)
                        .map((e, idx) => (
                          <tr key={e.id || idx}>
                            <td className="fw-bold text-primary">{e.meter_no}</td>
                            <td>{e.stage_name}</td>
                            <td><StatusBadge status={e.status} /></td>
                            <td className="text-muted font-mono small">{e.operator_id}</td>
                            <td className="text-secondary small">
                              {e.created_at ? new Date(e.created_at).toLocaleString() : 'Just now'}
                            </td>
                          </tr>
                        ))}
                      {(!analytics?.recentExecutions || analytics.recentExecutions.length === 0) && (
                        <tr>
                          <td colSpan="5" className="text-center py-4 text-muted">
                            No execution records logged yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {(analytics?.recentExecutions?.length || 0) > 0 && (
                  <Pagination
                    currentPage={opExecPage}
                    totalItems={analytics.recentExecutions.length}
                    pageSize={opExecPageSize}
                    onPageChange={setOpExecPage}
                    onPageSizeChange={(newSize) => {
                      setOpExecPageSize(newSize);
                      setOpExecPage(1);
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export function QCDashboardView() {
  return <MinimalAnalyticsDashboardView />;
}

export function ReportDashboardView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    reportService.getReports({ type: 'daily' }).then(res => {
      setData(res.report);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  if (loading) return <DashboardSkeleton cards={4} columns={5} />;

  const summary = data?.summary || {};

  return (
    <>
      <div className="row mb-4">
        <div className="col-12 d-flex justify-content-between align-items-center">
          <div>
            <h1 className="fs-3 mb-0 fw-bold">Analytics & Yield Reports</h1>
          </div>
          <Link to="/reports" className="btn btn-outline-secondary btn-sm">
            View Full Reports
          </Link>
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-4 col-12">
          <StatCard
            title="Total Tested Stages"
            value={summary.totalTested || 0}
            changeText="Recorded across all lines"
            variant="primary"
            icon="ti ti-chart-bar"
          />
        </div>
        <div className="col-md-4 col-12">
          <StatCard
            title="First Pass Yield (FPY)"
            value={`${summary.firstPassYieldPct || 100}%`}
            changeText="Target Limit ≥ 98%"
            variant="success"
            icon="ti ti-check"
          />
        </div>
        <div className="col-md-4 col-12">
          <StatCard
            title="QC Rejection Count"
            value={summary.qcRejected || 0}
            changeText="Total flagged issues"
            variant="danger"
            icon="ti ti-alert-circle"
          />
        </div>
      </div>
    </>
  );
}
