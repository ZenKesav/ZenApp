const { query } = require('../../core/database/connection');

const AnalysisService = {

  async getProductionReport({ start_date, end_date, stage_id, status } = {}) {
    let sql = `SELECT sr.*, m.batch_no, m.meter_model AS model FROM stage_results sr LEFT JOIN meter_mapping m ON (sr.meter_no = m.pcb_serial_no OR sr.meter_no = m.meter_serial_no)`;
    let params = [];
    let conds = [];

    if (stage_id) {
      conds.push(`sr.stage_id = ?`);
      params.push(Number(stage_id));
    }
    if (status) {
      conds.push(`sr.status = ?`);
      params.push(status);
    }
    if (conds.length > 0) sql += ` WHERE ` + conds.join(' AND ');

    sql += ` ORDER BY sr.id DESC LIMIT 500`;
    return await query.all(sql, params);
  },


  async getAttendanceHistory({ user_id, date, scope, self, search } = {}, currentUser) {
    try {
      const todayDate = new Date().toISOString().split('T')[0];
      await query.run(
        `UPDATE user_attendance_history 
         SET logout_time = login_time, status = 'SESSION_OUT' 
         WHERE (logout_time IS NULL OR status = 'LOGGED_IN') AND attendance_date < ?`,
        [todayDate]
      );

      await query.run(
        `UPDATE user_attendance_history 
         SET logout_time = CURRENT_TIMESTAMP, status = 'SESSION_OUT' 
         WHERE (logout_time IS NULL OR status = 'LOGGED_IN') AND id NOT IN (
           SELECT MAX(id) FROM user_attendance_history WHERE (logout_time IS NULL OR status = 'LOGGED_IN') GROUP BY user_id, employee_id
         )`
      );
    } catch (e) {}

    let sql = `SELECT * FROM user_attendance_history`;
    let params = [];
    let conds = [];

    const userRole = (currentUser?.role || '').toUpperCase();
    const isAdmin = (userRole === 'ADMIN' || userRole.includes('ADMIN')) && !userRole.includes('SUPERVISOR');
    const isSelfScope = scope === 'self' || scope === 'my' || self === 'true' || self === true;

    if (!isAdmin && currentUser) {
      conds.push(`(user_id = ? OR LOWER(employee_id) = LOWER(?))`);
      params.push(currentUser.id, currentUser.employee_id || '');
    } else if (isSelfScope && currentUser) {
      conds.push(`(user_id = ? OR LOWER(employee_id) = LOWER(?))`);
      params.push(currentUser.id, currentUser.employee_id || '');
    } else if (user_id) {
      conds.push(`(user_id = ? OR LOWER(employee_id) = LOWER(?))`);
      params.push(user_id, String(user_id));
    }

    if (date) {
      conds.push(`attendance_date = ?`);
      params.push(date);
    }
    if (search && search.trim()) {
      const s = `%${search.trim().toLowerCase()}%`;
      conds.push(`(LOWER(employee_id) LIKE ? OR LOWER(user_name) LIKE ? OR LOWER(name) LIKE ? OR LOWER(shift_name) LIKE ? OR LOWER(status) LIKE ?)`);
      params.push(s, s, s, s, s);
    }
    if (conds.length > 0) sql += ` WHERE ` + conds.join(' AND ');
    sql += ` ORDER BY id DESC LIMIT 200`;

    return await query.all(sql, params);
  },


  async getOperatorAnalytics({ operatorId = 'ALL', timeframe = 'day', shiftName = 'ALL', stageId = 'ALL', workId = 'ALL', roleType = 'ALL' } = {}) {
    try {
      const dbUsers = (await query.all(`SELECT employee_id, name, role FROM users ORDER BY employee_id ASC`)) || [];
      const dbShifts = (await query.all(`SELECT id, shift_name, start_time, end_time, duration_hours FROM shifts WHERE status = 'ACTIVE' OR status = 'true' ORDER BY id ASC`)) || [];
      const dbStages = (await query.all(`SELECT stage_number as stage_id, stage_name, description, line_type FROM production_stages ORDER BY stage_number ASC`)) || [];

      const availableOperators = dbUsers;
      const availableShifts = dbShifts;
      const availableStages = dbStages;

      let opUser = null;
      if (operatorId && operatorId !== 'ALL') {
        opUser = availableOperators.find(u =>
          u.employee_id && u.employee_id.toLowerCase() === operatorId.toLowerCase()
        );
        if (!opUser) {
          opUser = await query.get(
            `SELECT id, employee_id, name, role FROM users WHERE LOWER(employee_id) = LOWER(?) OR id = ?`,
            [operatorId, parseInt(operatorId) || 0]
          );
        }
      }
      const opName = opUser ? opUser.name : (operatorId === 'ALL' ? 'All Line Operators' : (operatorId || 'Operator'));
      const opIdStr = opUser ? opUser.employee_id : (operatorId === 'ALL' ? 'ALL' : (operatorId || 'OPERATOR'));

      let activeShiftObj = null;
      if (shiftName && shiftName !== 'ALL') {
        activeShiftObj = availableShifts.find(s => s.shift_name.toLowerCase() === shiftName.toLowerCase());
      }
      if (!activeShiftObj && availableShifts.length > 0) {
        activeShiftObj = availableShifts[0];
      }

      let resultsSql = `SELECT sr.*, ps.stage_name as mapped_stage_name 
                        FROM stage_results sr 
                        LEFT JOIN production_stages ps ON sr.stage_id = ps.stage_number 
                        WHERE 1=1`;
      let params = [];
      if (operatorId && operatorId !== 'ALL') {
        resultsSql += ` AND LOWER(sr.operator_id) = LOWER(?)`;
        params.push(operatorId);
      }
      if (stageId && stageId !== 'ALL') {
        resultsSql += ` AND sr.stage_id = ?`;
        params.push(parseInt(stageId, 10));
      }
      resultsSql += ` ORDER BY sr.id DESC LIMIT 500`;

      const dbResults = (await query.all(resultsSql, params)) || [];

      let jigResults = [];
      if (stageId === 'ALL' || parseInt(stageId, 10) === 4) {
        try {
          let jigSql = `SELECT record_id as id, cycle_id, nic_serial_no as meter_no, 4 as stage_id, test_status as status, COALESCE(is_printed, FALSE) as is_printed, COALESCE(is_print_verified, FALSE) as is_print_verified, COALESCE(is_qr_validated, FALSE) as is_qr_validated, qr_validation_status, operator_id, created_at 
                        FROM stage04_nic_print_records WHERE 1=1`;
          let jigParams = [];
          if (operatorId && operatorId !== 'ALL') {
            jigSql += ` AND LOWER(operator_id) = LOWER(?)`;
            jigParams.push(operatorId);
          }
          jigSql += ` ORDER BY id DESC LIMIT 1000`;
          jigResults = (await query.all(jigSql, jigParams)) || [];
        } catch (e) {
          jigResults = [];
        }
      }

      let stage8Results = [];
      if (stageId === 'ALL' || parseInt(stageId, 10) === 8) {
        try {
          let s8Sql = `SELECT r.id, r.meter_serial_no as meter_no, 8 as stage_id, r.test_status as status, r.operator_id, r.created_at
                       FROM stage08_pvc_seal_records r
                       LEFT JOIN users u ON (r.operator_id = u.employee_id OR r.operator_id = u.user_name OR r.operator_id = u.name)
                       WHERE 1=1`;
          let s8Params = [];
          if (operatorId && operatorId !== 'ALL') {
            s8Sql += ` AND (LOWER(COALESCE(r.operator_id, '')) = LOWER(?) OR LOWER(COALESCE(u.employee_id, '')) = LOWER(?) OR LOWER(COALESCE(u.user_name, '')) = LOWER(?) OR LOWER(COALESCE(u.name, '')) = LOWER(?))`;
            s8Params.push(operatorId, operatorId, operatorId, operatorId);
          }
          s8Sql += ` ORDER BY r.id DESC LIMIT 1000`;
          stage8Results = (await query.all(s8Sql, s8Params)) || [];
        } catch (e) {
          stage8Results = [];
        }
      }

      let stage9Results = [];
      if (stageId === 'ALL' || parseInt(stageId, 10) === 9) {
        try {
          let s9Sql = `SELECT r.id, r.work_id, r.meter_serial_no as meter_no, COALESCE(r.stage_id, 9) as stage_id, r.status, r.print, r.print_at, r.operator_id, r.created_at
                       FROM stage09_meter_records r
                       LEFT JOIN users u ON (r.operator_id = u.employee_id OR r.operator_id = u.user_name OR r.operator_id = u.name)
                       WHERE 1=1`;
          let s9Params = [];
          if (workId && workId !== 'ALL') {
            s9Sql += ` AND r.work_id = ?`;
            s9Params.push(workId);
          } else if (operatorId && operatorId !== 'ALL') {
            s9Sql += ` AND (LOWER(COALESCE(r.operator_id, '')) = LOWER(?) OR LOWER(COALESCE(u.employee_id, '')) = LOWER(?) OR LOWER(COALESCE(u.user_name, '')) = LOWER(?) OR LOWER(COALESCE(u.name, '')) = LOWER(?))`;
            s9Params.push(operatorId, operatorId, operatorId, operatorId);
          }
          if (String(roleType || '').toUpperCase() === 'OPERATOR') {
            s9Sql += ` AND UPPER(COALESCE(r.user_role, u.role, 'OPERATOR')) NOT LIKE '%SUPERVISOR%'
                       AND UPPER(COALESCE(r.user_role, u.role, 'OPERATOR')) NOT LIKE '%QC%'
                       AND UPPER(COALESCE(r.user_role, u.role, 'OPERATOR')) NOT LIKE '%QUALITY%'
                       AND UPPER(COALESCE(u.role, r.user_role, 'OPERATOR')) NOT LIKE '%ADMIN%'`;
          }
          s9Sql += ` ORDER BY r.id DESC LIMIT 1000`;
          stage9Results = (await query.all(s9Sql, s9Params)) || [];
        } catch (e) {
          stage9Results = [];
        }
      }

      const stageMap = {};
      availableStages.forEach(s => {
        stageMap[s.stage_id] = s.stage_name;
      });

      const excludeStage8 = (stageId === 'ALL' || parseInt(stageId, 10) === 8);
      const excludeStage9 = (stageId === 'ALL' || parseInt(stageId, 10) === 9);
      const filteredDbResults = dbResults.filter(r => {
        const sId = Number(r.stage_id);
        if (excludeStage8 && sId === 8) return false;
        if (excludeStage9 && sId === 9) return false;
        return true;
      });
      const allRecords = [
        ...filteredDbResults.map(r => ({
          id: `sr-${r.id}`,
          raw_id: r.id,
          meter_no: r.meter_no || `MTR-${r.id}`,
          stage_id: r.stage_id,
          stage_name: r.mapped_stage_name || r.stage_name || stageMap[r.stage_id] || `Stage ${r.stage_id}`,
          status: (r.status || 'PASS').toUpperCase(),
          operator_id: r.operator_id || '',
          created_at: r.created_at ? new Date(r.created_at) : new Date()
        })),
        ...jigResults.map(r => ({
          id: `jig-${r.id}`,
          raw_id: r.id,
          cycle_id: r.cycle_id || r.id,
          is_jig_channel: true,
          is_printed: Boolean(r.is_printed || r.is_print_verified),
          is_qr_validated: Boolean(r.is_qr_validated),
          qr_validation_status: r.qr_validation_status || null,
          meter_no: r.meter_no || `NIC-${r.id}`,
          stage_id: 4,
          stage_name: stageMap[4] || 'Stage 04: NIC Card Inside Print',
          status: (r.status || 'PASS').toUpperCase(),
          operator_id: r.operator_id || '',
          created_at: r.created_at ? new Date(r.created_at) : new Date()
        })),
        ...stage8Results.map(r => ({
          id: `s8-${r.id}`,
          raw_id: r.id,
          is_stage8_record: true,
          meter_no: r.meter_no || `S8-${r.id}`,
          stage_id: 8,
          stage_name: stageMap[8] || 'Stage 08: PVC Seal (Tag)',
          status: (r.status || 'PASS').toUpperCase(),
          operator_id: r.operator_id || '',
          created_at: r.created_at ? new Date(r.created_at) : new Date()
        })),
        ...stage9Results.map(r => {
          const isPrinted = String(r.print || '').trim().toLowerCase() === 'printed';
          const resolvedStageId = Number(r.stage_id) || 9;
          return {
            id: `s9-${r.id}`,
            raw_id: r.id,
            is_stage9_record: true,
            is_printed: isPrinted,
            meter_no: r.meter_no || `S9-${r.id}`,
            stage_id: resolvedStageId,
            stage_name: stageMap[resolvedStageId] || 'Stage 09: Meter Box Body Print',
            status: (r.status || 'PASS').toUpperCase(),
            operator_id: r.operator_id || '',
            created_at: r.created_at ? new Date(r.created_at) : new Date()
          };
        })
      ];

      allRecords.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      const tf = (timeframe || 'day').toLowerCase();
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

      const timeframeRecords = allRecords.filter(r => {
        const d = new Date(r.created_at);
        if (isNaN(d.getTime())) return true;

        if (tf === 'shift' || tf === 'day') {
          return d >= todayStart;
        } else if (tf === 'week') {
          const weekAgo = new Date(todayStart.getTime() - 7 * 24 * 60 * 60 * 1000);
          return d >= weekAgo;
        } else if (tf === 'month') {
          const monthAgo = new Date(todayStart.getTime() - 30 * 24 * 60 * 60 * 1000);
          return d >= monthAgo;
        } else if (tf === 'year') {
          const yearAgo = new Date(todayStart.getTime() - 365 * 24 * 60 * 60 * 1000);
          return d >= yearAgo;
        }
        return true;
      });

      const totalExecutions = timeframeRecords.length;
      const passedCount = timeframeRecords.filter(r => r.status === 'PASS' || r.status === 'PASSED' || r.status === 'VERIFIED').length;
      const duplicateCount = timeframeRecords.filter(r => r.status === 'DUPLICATE').length;
      const failedCount = timeframeRecords.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length;
      const holdCount = timeframeRecords.filter(r => r.status === 'HOLD' || r.status === 'PENDING').length;
      const yieldPercentage = totalExecutions > 0 ? parseFloat(((passedCount / totalExecutions) * 100).toFixed(1)) : 100.0;
      const distinctMeters = new Set(timeframeRecords.map(r => r.meter_no)).size;
      const avgCycleTimeSec = totalExecutions > 0 ? 42 : 0;

      const tfJigRecords = timeframeRecords.filter(r => r.is_jig_channel);
      const stage4Summary = {
        totalCycles: new Set(tfJigRecords.map(r => r.cycle_id || r.raw_id)).size,
        totalChannels: tfJigRecords.length,
        passedChannels: tfJigRecords.filter(r => r.status === 'PASS' || r.status === 'PASSED').length,
        failedChannels: tfJigRecords.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length,
        printedCount: tfJigRecords.filter(r => r.is_printed).length,
        qrValidatedCount: tfJigRecords.filter(r => r.is_qr_validated).length
      };

      const tfStage8Records = timeframeRecords.filter(r => Number(r.stage_id) === 8);
      const s8Total = tfStage8Records.length;
      const s8Pass = tfStage8Records.filter(r => r.status === 'PASS' || r.status === 'PASSED' || r.status === 'VERIFIED').length;
      const s8Fail = tfStage8Records.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length;
      const s8Duplicate = tfStage8Records.filter(r => r.status === 'DUPLICATE').length;
      const stage8Summary = { totalCount: s8Total, passCount: s8Pass, failCount: s8Fail, duplicateCount: s8Duplicate, passRate: s8Total > 0 ? parseFloat(((s8Pass / s8Total) * 100).toFixed(1)) : 100.0 };

      const tfStage9Records = timeframeRecords.filter(r => Number(r.stage_id) === 9);
      const s9Total = tfStage9Records.length;
      const s9Pass = tfStage9Records.filter(r => r.status === 'PASS' || r.status === 'PASSED' || r.status === 'VERIFIED').length;
      const s9Fail = tfStage9Records.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length;
      const s9Printed = tfStage9Records.filter(r => r.is_printed).length;
      const s9PendingPrint = tfStage9Records.filter(r => !r.is_printed && r.status !== 'FAIL' && r.status !== 'FAILED' && r.status !== 'REJECTED').length;
      const stage9Summary = {
        totalCount: s9Total,
        passCount: s9Pass,
        failCount: s9Fail,
        printedCount: s9Printed,
        pendingPrintCount: s9PendingPrint,
        passRate: s9Total > 0 ? parseFloat(((s9Pass / s9Total) * 100).toFixed(1)) : 100.0
      };

      const summary = { totalExecutions, passedCount, failedCount, duplicateCount, holdCount, yieldPercentage, avgCycleTimeSec, distinctMeters, stage4: stage4Summary, stage8: stage8Summary, stage9: stage9Summary };

      const buildSlotMetrics = (label, slotRecords) => {
        const tot = slotRecords.length;
        const pass = slotRecords.filter(r => r.status === 'PASS' || r.status === 'PASSED' || r.status === 'VERIFIED').length;
        const dup = slotRecords.filter(r => r.status === 'DUPLICATE').length;
        const fail = slotRecords.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length;
        const jigSlot = slotRecords.filter(r => r.is_jig_channel);
        const s9Slot = slotRecords.filter(r => Number(r.stage_id) === 9);
        return {
          label,
          total: tot,
          passed: pass,
          failed: fail,
          duplicate: dup,
          yieldPct: tot > 0 ? parseFloat(((pass / tot) * 100).toFixed(1)) : 100,
          cycles: new Set(jigSlot.map(r => r.cycle_id || r.raw_id)).size,
          channels: jigSlot.length,
          channelPassed: jigSlot.filter(r => r.status === 'PASS' || r.status === 'PASSED').length,
          channelFailed: jigSlot.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length,
          printed: jigSlot.filter(r => r.is_printed).length,
          qrValidated: jigSlot.filter(r => r.is_qr_validated).length,
          s9Printed: s9Slot.filter(r => r.is_printed).length,
          s9PendingPrint: s9Slot.filter(r => !r.is_printed && r.status !== 'FAIL' && r.status !== 'FAILED' && r.status !== 'REJECTED').length
        };
      };

      let trendData = [];
      if (tf === 'shift') {
        const shiftHours = [
          { label: '09:00 AM', hour: 9 },
          { label: '10:00 AM', hour: 10 },
          { label: '11:00 AM', hour: 11 },
          { label: '12:00 PM', hour: 12 },
          { label: '01:00 PM', hour: 13 },
          { label: '02:00 PM', hour: 14 },
          { label: '03:00 PM', hour: 15 },
          { label: '04:00 PM', hour: 16 },
          { label: '05:00 PM', hour: 17 }
        ];
        trendData = shiftHours.map(slot => {
          const slotRecords = timeframeRecords.filter(r => new Date(r.created_at).getHours() === slot.hour);
          return buildSlotMetrics(slot.label, slotRecords);
        });
      } else if (tf === 'day') {
        const dayHours = [
          { label: '08:00', hour: 8 },
          { label: '09:00', hour: 9 },
          { label: '10:00', hour: 10 },
          { label: '11:00', hour: 11 },
          { label: '12:00', hour: 12 },
          { label: '13:00', hour: 13 },
          { label: '14:00', hour: 14 },
          { label: '15:00', hour: 15 },
          { label: '16:00', hour: 16 },
          { label: '17:00', hour: 17 }
        ];
        trendData = dayHours.map(slot => {
          const slotRecords = timeframeRecords.filter(r => new Date(r.created_at).getHours() === slot.hour);
          return buildSlotMetrics(slot.label, slotRecords);
        });
      } else if (tf === 'week') {
        const weekDays = [
          { label: 'Mon', day: 1 },
          { label: 'Tue', day: 2 },
          { label: 'Wed', day: 3 },
          { label: 'Thu', day: 4 },
          { label: 'Fri', day: 5 },
          { label: 'Sat', day: 6 },
          { label: 'Sun', day: 0 }
        ];
        trendData = weekDays.map(slot => {
          const slotRecords = timeframeRecords.filter(r => new Date(r.created_at).getDay() === slot.day);
          return buildSlotMetrics(slot.label, slotRecords);
        });
      } else if (tf === 'month') {
        const monthWeeks = [
          { label: 'Week 1', minDay: 1, maxDay: 7 },
          { label: 'Week 2', minDay: 8, maxDay: 14 },
          { label: 'Week 3', minDay: 15, maxDay: 21 },
          { label: 'Week 4', minDay: 22, maxDay: 31 }
        ];
        trendData = monthWeeks.map(slot => {
          const slotRecords = timeframeRecords.filter(r => {
            const dayOfMonth = new Date(r.created_at).getDate();
            return dayOfMonth >= slot.minDay && dayOfMonth <= slot.maxDay;
          });
          return buildSlotMetrics(slot.label, slotRecords);
        });
      } else if (tf === 'year') {
        const yearMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        trendData = yearMonths.map((mLabel, mIdx) => {
          const slotRecords = timeframeRecords.filter(r => new Date(r.created_at).getMonth() === mIdx);
          return buildSlotMetrics(mLabel, slotRecords);
        });
      }

      const stgFilter = (stageId && stageId !== 'ALL') ? parseInt(stageId, 10) : null;
      const stagesToBuild = stgFilter
        ? availableStages.filter(s => (s.stage_id || s.stage_number) === stgFilter)
        : availableStages;

      const stageBreakdown = stagesToBuild.map((stg) => {
        const sId = stg.stage_id || stg.stage_number;
        const sName = stg.stage_name || `Stage ${sId}`;
        const stgRecords = timeframeRecords.filter(r => Number(r.stage_id) === Number(sId));
        const totStg = stgRecords.length;
        const passStg = stgRecords.filter(r => r.status === 'PASS' || r.status === 'PASSED').length;
        const failStg = stgRecords.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length;
        const holdStg = stgRecords.filter(r => r.status === 'HOLD' || r.status === 'PENDING').length;
        const stgYield = totStg > 0 ? parseFloat(((passStg / totStg) * 100).toFixed(1)) : 100.0;

        return {
          stage_id: sId,
          stage_name: sName,
          description: stg.description || '',
          line_type: stg.line_type || 'Main Meter Assembly Line',
          total: totStg,
          passed: passStg,
          failed: failStg,
          hold: holdStg,
          yieldPct: stgYield,
          avgCycleTimeSec: totStg > 0 ? 42 : 0,
          status: totStg === 0 ? 'NO ACTIVITY' : (stgYield >= 98.0 ? 'EXCELLENT' : (stgYield >= 95.0 ? 'GOOD' : 'ATTENTION'))
        };
      });

      const shiftBreakdown = availableShifts.map((s) => {
        const isSelected = (shiftName === 'ALL' || s.shift_name.toLowerCase() === shiftName.toLowerCase());
        const shiftRecords = isSelected ? timeframeRecords : [];
        const totShift = shiftRecords.length;
        const passShift = shiftRecords.filter(r => r.status === 'PASS' || r.status === 'PASSED').length;
        const failShift = shiftRecords.filter(r => r.status === 'FAIL' || r.status === 'FAILED' || r.status === 'REJECTED').length;
        const sYield = totShift > 0 ? parseFloat(((passShift / totShift) * 100).toFixed(1)) : 100.0;

        return {
          shift_id: s.id,
          shift_name: s.shift_name,
          shift_time: `${s.start_time || '09:00'} - ${s.end_time || '18:00'}`,
          duration_hours: s.duration_hours || 8,
          total: totShift,
          passed: passShift,
          failed: failShift,
          yieldPct: sYield
        };
      });

      const recentExecutions = allRecords.slice(0, 15).map(r => ({
        id: r.raw_id || r.id,
        meter_no: r.meter_no,
        stage_id: r.stage_id,
        stage_name: r.stage_name,
        status: r.status,
        operator_id: r.operator_id || (opUser ? opUser.employee_id : operatorId),
        created_at: r.created_at
      }));

      return {
        operator: {
          employee_id: opIdStr,
          name: opName,
          role: opUser ? opUser.role : (operatorId === 'ALL' ? 'All Roles' : 'Operator'),
          currentShift: {
            shift_name: activeShiftObj ? activeShiftObj.shift_name : (shiftName !== 'ALL' ? shiftName : 'General Shift'),
            shift_time: activeShiftObj ? `${activeShiftObj.start_time || '09:00'} - ${activeShiftObj.end_time || '18:00'}` : '09:00 AM - 06:00 PM'
          }
        },
        timeframe,
        selectedShift: shiftName,
        selectedStage: stageId,
        summary,
        availableShifts,
        availableOperators,
        availableStages,
        trendData,
        stageBreakdown,
        shiftBreakdown,
        recentExecutions
      };
    } catch (err) {
      console.error('Error fetching operator analytics:', err);
      throw err;
    }
  }

};

module.exports = AnalysisService;
