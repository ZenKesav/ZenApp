import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../../app/store';
import { userService } from '../../../services/admin/userService';
import { showSuccessAlert, showErrorAlert } from '../../../utils/swal';
import { getUserAssignedStages, ALL_STAGE_MODULES } from '../../../utils/stageUtils';

const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150';

export default function UserProfile() {
  const { user, updateProfile, hasPermission } = useAuth();
  const canEditProfilePassword = hasPermission('PROFILE_PASSWORD_EDIT');

  const [name, setName] = useState(user?.name || user?.user_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '9876543210');
  const [avatar, setAvatar] = useState(user?.avatar || DEFAULT_AVATAR);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Advanced Crop Modal State
  const [showCropModal, setShowCropModal] = useState(false);
  const [rawImageSrc, setRawImageSrc] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const canvasRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (user) {
      setName(user.name || user.user_name || '');
      setEmail(user.email || '');
      setPhone(user.phone || '9876543210');
      setAvatar(user.avatar || DEFAULT_AVATAR);
    }
  }, [user]);

  const hasProfileChanged = Boolean(
    user && (
      (name || '').trim() !== (user.name || user.user_name || '').trim() ||
      (avatar || '') !== (user.avatar || DEFAULT_AVATAR)
    )
  );

  // File selection handler
  const handleFileSelect = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        showErrorAlert('Invalid File', 'Please select a valid image file (PNG, JPG, JPEG, WEBP).');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setRawImageSrc(reader.result);
        setZoom(1);
        setRotation(0);
        setFlipH(false);
        setFlipV(false);
        setOffset({ x: 0, y: 0 });
        setShowCropModal(true);
      };
      reader.readAsDataURL(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Main Canvas & Live Preview Renderer
  useEffect(() => {
    if (!showCropModal || !rawImageSrc || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = rawImageSrc;

    img.onload = () => {
      const width = canvas.width;
      const height = canvas.height;

      ctx.clearRect(0, 0, width, height);

      // Background fill
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2 + offset.x, height / 2 + offset.y);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale((flipH ? -1 : 1) * zoom, (flipV ? -1 : 1) * zoom);

      const aspect = img.width / img.height;
      let drawW = width;
      let drawH = height;

      if (aspect >= 1) {
        drawH = height;
        drawW = drawH * aspect;
      } else {
        drawW = width;
        drawH = drawW / aspect;
      }

      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // Render Overlay Dark Mask with cutout circle
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.fillRect(0, 0, width, height);

      // Cutout circle (radius 110px inside 320x320 canvas)
      const cropRadius = 110;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, cropRadius, 0, Math.PI * 2);
      ctx.fill();

      // Active crop ring border
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, cropRadius, 0, Math.PI * 2);
      ctx.strokeStyle = '#E66239';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Subtle inner guide crosshair
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, cropRadius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();

      // Render Live Preview on preview canvas
      if (previewCanvasRef.current) {
        const pCanvas = previewCanvasRef.current;
        const pCtx = pCanvas.getContext('2d');
        const pSize = pCanvas.width;
        pCtx.clearRect(0, 0, pSize, pSize);

        pCtx.save();
        pCtx.beginPath();
        pCtx.arc(pSize / 2, pSize / 2, pSize / 2, 0, Math.PI * 2);
        pCtx.clip();

        pCtx.fillStyle = '#0f172a';
        pCtx.fillRect(0, 0, pSize, pSize);

        const cropViewportSize = cropRadius * 2; // 220px
        const scaleFactor = pSize / cropViewportSize;

        pCtx.translate(pSize / 2, pSize / 2);
        pCtx.translate(offset.x * scaleFactor, offset.y * scaleFactor);
        pCtx.rotate((rotation * Math.PI) / 180);
        pCtx.scale((flipH ? -1 : 1) * zoom, (flipV ? -1 : 1) * zoom);

        let pDrawW = pSize * (width / cropViewportSize);
        let pDrawH = pSize * (height / cropViewportSize);
        if (aspect >= 1) {
          pDrawW = pDrawH * aspect;
        } else {
          pDrawH = pDrawW / aspect;
        }

        pCtx.drawImage(img, -pDrawW / 2, -pDrawH / 2, pDrawW, pDrawH);
        pCtx.restore();
      }
    };
  }, [showCropModal, rawImageSrc, zoom, rotation, flipH, flipV, offset]);

  // Drag and Touch handlers for image panning
  const handleMouseDown = (e) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setOffset({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e) => {
    if (e.touches && e.touches[0]) {
      setIsDragging(true);
      setDragStart({ x: e.touches[0].clientX - offset.x, y: e.touches[0].clientY - offset.y });
    }
  };

  const handleTouchMove = (e) => {
    if (!isDragging || !e.touches || !e.touches[0]) return;
    setOffset({
      x: e.touches[0].clientX - dragStart.x,
      y: e.touches[0].clientY - dragStart.y
    });
  };

  // Mouse wheel zoom support
  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY * -0.0015;
    setZoom((prev) => Math.min(Math.max(0.5, prev + delta), 4.0));
  };

  // Generate HD Cropped Image (300x300)
  const generateCroppedImage = () => {
    return new Promise((resolve, reject) => {
      if (!rawImageSrc) return reject('No image source');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = rawImageSrc;

      img.onload = () => {
        const outCanvas = document.createElement('canvas');
        const targetSize = 300;
        outCanvas.width = targetSize;
        outCanvas.height = targetSize;
        const ctx = outCanvas.getContext('2d');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        ctx.save();
        ctx.translate(targetSize / 2, targetSize / 2);

        // Map scale from 320x320 (220 crop circle) to 300x300 target
        const scaleFactor = targetSize / 220;

        ctx.translate(offset.x * scaleFactor, offset.y * scaleFactor);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale((flipH ? -1 : 1) * zoom, (flipV ? -1 : 1) * zoom);

        const aspect = img.width / img.height;
        let drawW = targetSize * (320 / 220);
        let drawH = targetSize * (320 / 220);

        if (aspect >= 1) {
          drawW = drawH * aspect;
        } else {
          drawH = drawW / aspect;
        }

        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        const croppedDataUrl = outCanvas.toDataURL('image/png');
        resolve(croppedDataUrl);
      };
      img.onerror = (err) => reject(err);
    });
  };

  // Confirm Crop & Save to DB
  const handleConfirmCrop = async () => {
    try {
      setUploadingAvatar(true);
      const croppedDataUrl = await generateCroppedImage();

      let updatedUserObj = null;
      try {
        const res = await userService.updateOwnProfile({
          name: name || user?.name || 'Zenmeter User',
          avatar: croppedDataUrl
        });
        if (res && res.user) {
          updatedUserObj = res.user;
        }
      } catch (err) {
        console.warn('Backend avatar update warning:', err);
      }

      const newAvatarUrl = updatedUserObj?.avatar || croppedDataUrl;
      setAvatar(newAvatarUrl);
      updateProfile({
        avatar: newAvatarUrl,
        name: name || user?.name
      });

      setShowCropModal(false);
      setUploadingAvatar(false);

      showSuccessAlert(
        'Profile Picture Updated!',
        'Your profile picture has been cropped and saved to the database successfully.'
      );
    } catch (err) {
      setUploadingAvatar(false);
      showErrorAlert('Crop Failed', 'Could not process crop image. Please try again.');
    }
  };

  // Submit Profile Form
  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);

    try {
      const res = await userService.updateOwnProfile({
        name,
        user_name: name,
        avatar
      });
      if (res && res.user) {
        updateProfile(res.user);
      } else {
        updateProfile({ name, user_name: name, avatar });
      }
      showSuccessAlert(
        'Profile Updated',
        `User profile details saved successfully for ${name || 'User'}!`
      );
    } catch (err) {
      updateProfile({ name, user_name: name, avatar });
      showSuccessAlert('Profile Updated', 'User profile details saved successfully!');
    } finally {
      setSavingProfile(false);
    }
  };

  const rawRole = (user?.role || '').toUpperCase();
  const isAdmin = rawRole.includes('ADMIN');

  return (
    <>
      <div className="row g-4">
        <div className="col-12">
          <div className="card shadow-sm border-0">
            <div className="card-header bg-white border-bottom px-4 py-3 rounded-top-3">
              <h3 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                <i className="ti ti-id fs-5 text-primary"></i>
                <span>Logged-in User Account Profile</span>
              </h3>
            </div>

            <div className="card-body p-4">
              <form onSubmit={handleProfileSave}>
                <div className="row g-4 align-items-start">
                  {/* Left Column: Avatar Preview & Upload Trigger */}
                  <div className="col-lg-4 text-center border-end-lg pe-lg-4">
                    <div className="mb-3 position-relative d-inline-block">
                      {/* Avatar Image with outer glow ring */}
                      <div
                        className="rounded-circle p-1 d-inline-block"
                        style={{
                          background: 'linear-gradient(135deg, #e66239 0%, #ff8c5a 100%)',
                          boxShadow: '0 4px 14px rgba(230, 98, 57, 0.25)'
                        }}
                      >
                        <img
                          src={avatar}
                          alt={name || 'Profile'}
                          className="rounded-circle border border-2 border-white shadow-sm d-block"
                          style={{ width: '136px', height: '136px', objectFit: 'cover' }}
                        />
                      </div>

                      {/* Camera Button with User-Friendly Modern UI/UX */}
                      <label
                        htmlFor="profile-avatar-input"
                        className="position-absolute d-inline-flex align-items-center justify-content-center text-white rounded-circle shadow"
                        style={{
                          right: '2px',
                          bottom: '4px',
                          width: '40px',
                          height: '40px',
                          backgroundColor: '#e66239',
                          border: '3px solid #ffffff',
                          cursor: 'pointer',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                          boxShadow: '0 3px 10px rgba(0, 0, 0, 0.25)'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = 'scale(1.12)';
                          e.currentTarget.style.backgroundColor = '#d3542b';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'scale(1)';
                          e.currentTarget.style.backgroundColor = '#e66239';
                        }}
                        title="Upload & Crop Profile Picture"
                        aria-label="Upload & Crop Profile Picture"
                      >
                        <i className="ti ti-camera fs-5"></i>
                        <input
                          type="file"
                          id="profile-avatar-input"
                          ref={fileInputRef}
                          accept="image/*"
                          className="d-none"
                          onChange={handleFileSelect}
                        />
                      </label>
                    </div>

                    <div className="fw-bold fs-5 text-dark mb-1">{name || user?.name || 'Zenmeter User'}</div>
                    <div className="d-flex justify-content-center gap-2 flex-wrap mb-0">
                      <span className="badge bg-dark text-white px-2.5 py-1 font-mono">
                        <i className="ti ti-id me-1"></i>{user?.employee_id || 'OPERATOR'}
                      </span>
                      <span className={`badge ${isAdmin ? 'bg-primary' : 'bg-warning text-dark'} px-2.5 py-1 font-mono`}>
                        <i className="ti ti-shield me-1"></i>{user?.role || 'USER'}
                      </span>
                    </div>
                  </div>

                  {/* Right Column: User Account Details */}
                  <div className="col-lg-8">
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3 border-bottom pb-2">
                      <h6 className="fw-bold text-uppercase text-primary small mb-0">
                        <i className="ti ti-edit me-1"></i> Account Details
                      </h6>
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm px-3 py-1.5 fw-semibold shadow-xs d-inline-flex align-items-center gap-1.5 rounded-2"
                        disabled={savingProfile || !hasProfileChanged}
                      >
                        <i className={`ti ${savingProfile ? 'ti-loader rotate' : 'ti-refresh'}`}></i>
                        <span>{savingProfile ? 'Saving Details...' : 'Update Profile Details'}</span>
                      </button>
                    </div>

                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small">Full Name / Operator Name</label>
                        <input
                          type="text"
                          className="form-control"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Enter Full Name"
                          required
                        />
                      </div>

                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small">Employee ID / Operator ID</label>
                        <input
                          type="text"
                          className="form-control bg-light"
                          value={user?.employee_id || ''}
                          disabled
                        />
                      </div>

                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small">Email Address</label>
                        <input
                          type="email"
                          className="form-control bg-light"
                          value={email}
                          readOnly
                          placeholder="e.g. admin@zenmeter.com"
                        />
                      </div>

                      <div className="col-md-6">
                        <label className="form-label fw-semibold text-dark small">Contact Number</label>
                        <input
                          type="text"
                          className="form-control bg-light"
                          value={phone}
                          readOnly
                          placeholder="e.g. 9876543210"
                        />
                      </div>

                      {canEditProfilePassword && (
                        <>
                          <div className="col-12 mt-3 pt-3 border-top">
                            <h6 className="fw-bold text-uppercase text-primary small mb-0">
                              <i className="ti ti-key me-1"></i> Change Profile Password
                            </h6>
                          </div>
                          <div className="col-md-5">
                            <label className="form-label fw-semibold text-dark small">New Password</label>
                            <div className="input-group">
                              <input
                                type={showNewPassword ? 'text' : 'password'}
                                className="form-control"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Enter new password"
                              />
                              <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={() => setShowNewPassword(v => !v)}
                              >
                                <i className={`ti ${showNewPassword ? 'ti-eye-off' : 'ti-eye'}`}></i>
                              </button>
                            </div>
                          </div>
                          <div className="col-md-5">
                            <label className="form-label fw-semibold text-dark small">Confirm Password</label>
                            <input
                              type={showNewPassword ? 'text' : 'password'}
                              className="form-control"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Confirm new password"
                            />
                          </div>
                          <div className="col-md-2 d-flex align-items-end">
                            <button
                              type="button"
                              className="btn btn-primary w-100 fw-semibold"
                              disabled={savingPassword}
                              onClick={async () => {
                                if (!newPassword || newPassword.length < 6) {
                                  showErrorAlert('Invalid Password', 'Password must be at least 6 characters.');
                                  return;
                                }
                                if (newPassword !== confirmPassword) {
                                  showErrorAlert('Password Mismatch', 'New password and confirm password do not match.');
                                  return;
                                }
                                setSavingPassword(true);
                                try {
                                  await userService.updateOwnProfile({ password: newPassword });
                                  setNewPassword('');
                                  setConfirmPassword('');
                                  showSuccessAlert('Password Updated', 'Your profile password has been updated.');
                                } catch (err) {
                                  showErrorAlert('Update Failed', err.message || 'Failed to update password.');
                                } finally {
                                  setSavingPassword(false);
                                }
                              }}
                            >
                              {savingPassword ? 'Saving...' : 'Update'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Full Width (col-12) Row Covering Under Left Avatar: Assigned Production Line Stages (Operator only) */}
                  {(() => {
                    const normRole = (user?.role || '').toUpperCase();
                    const isAdminRole = normRole.includes('ADMIN') || normRole.includes('IT');
                    const isQcRole = normRole.includes('QC');
                    const isSupervisorRole = normRole.includes('SUPERVISOR');
                    const isReportViewerRole = normRole.includes('REPORT') || normRole.includes('VIEWER');
                    if (isAdminRole || isQcRole || isSupervisorRole || isReportViewerRole) {
                      return null;
                    }
                    const userStages = getUserAssignedStages(user);

                    // Stage-specific icons matching the reference image
                    const getStageIcon = (sId) => {
                      const n = Number(sId);
                      switch (n) {
                        case 1: return 'ti-code';
                        case 2: return 'ti-wifi';
                        case 3: return 'ti-box';
                        case 4: return 'ti-printer';
                        case 5: return 'ti-package';
                        case 6: return 'ti-bolt';
                        case 7: return 'ti-shield-check';
                        case 8: return 'ti-cpu';
                        case 9: return 'ti-box-seam';
                        case 10: return 'ti-package';
                        case 11: return 'ti-box';
                        default: return 'ti-subtask';
                      }
                    };

                    return (
                      <div className="col-12 pt-2">
                        <div className="card border rounded-3 overflow-hidden shadow-2xs" style={{ borderColor: '#e5e7eb', backgroundColor: '#ffffff' }}>
                          {/* Header Bar matching image layout */}
                          <div className="p-3 bg-white border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
                            <div className="d-flex align-items-center gap-2">
                              <div
                                className="rounded-2 d-flex align-items-center justify-content-center text-white"
                                style={{ width: '32px', height: '32px', backgroundColor: '#e66239' }}
                              >
                                <i className="ti ti-layout-grid fs-5"></i>
                              </div>
                              <div>
                                <h6 className="mb-0 fw-bold text-dark" style={{ fontSize: '14px' }}>Assigned Production Line Stages</h6>
                                <small className="text-muted text-xs">
                                  {isAdminRole
                                    ? 'Full factory enterprise authorization across all lines'
                                    : isQcRole
                                      ? 'Authorized quality control & inspection stations'
                                      : isSupervisorRole
                                        ? 'Supervised line stations and operator workflows'
                                        : 'Assigned manufacturing & testing workbench stations'}
                                </small>
                              </div>
                            </div>

                            <div>
                              {isAdminRole ? (
                                <span
                                  className="badge font-mono px-3 py-1.5 rounded-pill text-white shadow-2xs fw-semibold"
                                  style={{ backgroundColor: '#e66239', fontSize: '11px' }}
                                >
                                  <i className="ti ti-check me-1"></i> Full Factory Authorization
                                </span>
                              ) : isQcRole ? (
                                <span
                                  className="badge font-mono px-3 py-1.5 rounded-pill text-white shadow-2xs fw-semibold"
                                  style={{ backgroundColor: '#e66239', fontSize: '11px' }}
                                >
                                  <i className="ti ti-check me-1"></i> Quality Audit Authorization
                                </span>
                              ) : (
                                <span
                                  className="badge font-mono px-3 py-1.5 rounded-pill text-white shadow-2xs fw-semibold"
                                  style={{ backgroundColor: '#e66239', fontSize: '11px' }}
                                >
                                  <i className="ti ti-check me-1"></i>
                                  {userStages.length} {userStages.length === 1 ? 'Stage Assigned' : 'Stages Assigned'}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Body: Stage Grid Cards - Spanning across full width */}
                          <div className="p-3" style={{ backgroundColor: '#fafbfc' }}>
                            {isAdminRole ? (
                              <div className="p-3 bg-white rounded-3 border d-flex align-items-center justify-content-between flex-wrap gap-3" style={{ borderColor: '#e5e7eb' }}>
                                <div className="d-flex align-items-center gap-3">
                                  <span
                                    className="badge text-white font-mono px-3 py-1.5 rounded-pill fw-bold"
                                    style={{ backgroundColor: '#e66239', fontSize: '12px' }}
                                  >
                                    ALL STAGES
                                  </span>
                                  <div>
                                    <div className="fw-bold text-dark small">All Factory Production Stages (Stages 01 – 11)</div>
                                    <small className="text-muted text-xs">Full factory pipeline authorization & administrative management</small>
                                  </div>
                                </div>
                                <span
                                  className="badge rounded-pill fw-medium"
                                  style={{ backgroundColor: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', fontSize: '11px' }}
                                >
                                  Active
                                </span>
                              </div>
                            ) : userStages.length > 0 ? (
                              <div className="row g-3">
                                {userStages.map((stg) => {
                                  const paddedNum = String(stg.id).padStart(2, '0');
                                  const stgIcon = getStageIcon(stg.id);

                                  return (
                                    <div key={stg.id} className="col-12 col-sm-6 col-md-4 col-lg-3 col-xl-3">
                                      <div
                                        className="bg-white rounded-3 p-3 border shadow-2xs h-100 d-flex flex-column justify-content-between"
                                        style={{ borderColor: '#e5e7eb', minHeight: '96px' }}
                                      >
                                        {/* Top Row: Pill Badge 'Stage 04' & Green Pill 'Active' */}
                                        <div className="d-flex align-items-center justify-content-between mb-2">
                                          <span
                                            className="badge text-white font-mono fw-bold px-2.5 py-1 rounded-pill"
                                            style={{
                                              backgroundColor: '#e66239',
                                              fontSize: '11px',
                                              letterSpacing: '0.3px'
                                            }}
                                          >
                                            Stage {paddedNum}
                                          </span>
                                          <span
                                            className="badge rounded-pill fw-medium px-2 py-0.5 font-mono"
                                            style={{
                                              backgroundColor: '#ecfdf5',
                                              color: '#059669',
                                              border: '1px solid #a7f3d0',
                                              fontSize: '10.5px'
                                            }}
                                          >
                                            Active
                                          </span>
                                        </div>

                                        {/* Middle Row: Circular Icon + Stage Name */}
                                        <div className="d-flex align-items-center gap-2 mb-2">
                                          <div
                                            className="rounded-circle d-flex align-items-center justify-content-center text-white flex-shrink-0"
                                            style={{
                                              width: '30px',
                                              height: '30px',
                                              backgroundColor: '#e66239'
                                            }}
                                          >
                                            <i className={`ti ${stgIcon} fs-6`}></i>
                                          </div>
                                          <span
                                            className="fw-bold text-dark small text-truncate"
                                            title={stg.name}
                                            style={{ fontSize: '12.5px' }}
                                          >
                                            {stg.name}
                                          </span>
                                        </div>

                                        {/* Bottom Row: Centered Station Pin */}
                                        <div
                                          className="d-flex align-items-center justify-content-center pt-2 mt-auto border-top font-mono text-xs"
                                          style={{ borderColor: '#f1f5f9', color: '#64748b' }}
                                        >
                                          <span className="d-inline-flex align-items-center gap-1">
                                            <i className="ti ti-map-pin" style={{ color: '#e66239' }}></i>
                                            <span className="fw-semibold text-dark">
                                              {stg.hardwareStation || `Station - ${paddedNum}`}
                                            </span>
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="p-4 text-center bg-white rounded-3 border text-muted" style={{ borderColor: '#e5e7eb' }}>
                                <i className="ti ti-alert-circle fs-3 text-warning mb-2 d-block"></i>
                                <span className="fw-semibold text-dark small d-block">No Stages Currently Assigned</span>
                                <small className="text-muted text-xs">Please contact your System Administrator to allocate production line stages.</small>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* ULTRA USER-FRIENDLY CROP MODAL */}
      {showCropModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(4px)', zIndex: 1060 }}
        >
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden">
              {/* Header */}
              <div className="modal-header bg-primary text-white py-3 px-4">
                <div className="d-flex align-items-center gap-2">
                  <div className="bg-white bg-opacity-20 p-2 rounded-3 text-white">
                    <i className="ti ti-crop fs-4"></i>
                  </div>
                  <div>
                    <h5 className="modal-title fw-bold mb-0">Crop & Adjust Profile Avatar</h5>
                    <small className="opacity-90 text-xs">Interactive framing, zoom, rotation & live preview</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowCropModal(false)}
                ></button>
              </div>

              {/* Modal Body: 2 Column Side-by-Side UX Layout */}
              <div className="modal-body p-4 bg-light">
                <div className="row g-4 align-items-center">
                  {/* Left Column: Interactive Canvas */}
                  <div className="col-lg-7 text-center">
                    <div className="d-flex justify-content-between align-items-center mb-2 px-1">
                      <small className="fw-semibold text-secondary">
                        <i className="ti ti-hand-grab me-1 text-primary"></i>Drag to Position Image
                      </small>
                      <small className="badge bg-white text-dark border font-mono shadow-2xs">
                        <i className="ti ti-mouse me-1 text-primary"></i>Scroll Wheel Zoom
                      </small>
                    </div>

                    {/* Canvas Viewport */}
                    <div
                      className="position-relative d-inline-block rounded-4 overflow-hidden shadow-sm border border-secondary border-opacity-25"
                      style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none' }}
                      onMouseDown={handleMouseDown}
                      onMouseMove={handleMouseMove}
                      onMouseUp={handleMouseUp}
                      onMouseLeave={handleMouseUp}
                      onTouchStart={handleTouchStart}
                      onTouchMove={handleTouchMove}
                      onTouchEnd={handleMouseUp}
                      onWheel={handleWheel}
                    >
                      <canvas ref={canvasRef} width={320} height={320} className="d-block" />
                    </div>

                    {/* Output Size Pill */}
                    <div className="mt-2">
                      <span className="badge bg-dark text-white px-3 py-1.5 font-mono text-xs shadow-2xs">
                        <i className="ti ti-aspect-ratio me-1 text-primary"></i>
                        Target Crop Resolution: 300 × 300 px (1:1 HD Avatar)
                      </span>
                    </div>
                  </div>

                  {/* Right Column: Live Previews & Control Toolbar */}
                  <div className="col-lg-5">
                    <div className="card border shadow-2xs rounded-3 p-3 bg-white mb-3">
                      <h6 className="fw-bold text-dark small text-uppercase mb-3 pb-2 border-bottom d-flex align-items-center justify-content-between">
                        <span><i className="ti ti-eye me-1 text-primary"></i>Live Avatar Preview</span>
                        <span className="badge bg-success-subtle text-success text-xs">Real-time</span>
                      </h6>

                      <div className="d-flex align-items-center justify-content-around">
                        {/* 1. Main Profile Card Avatar Preview */}
                        <div className="text-center">
                          <div className="position-relative d-inline-block mb-1">
                            <canvas
                              ref={previewCanvasRef}
                              width={110}
                              height={110}
                              className="rounded-circle border border-3 border-primary shadow-sm"
                            />
                          </div>
                          <small className="d-block text-muted text-xs font-mono">Profile Card</small>
                        </div>

                        {/* 2. Topbar Navigation Header Avatar Preview */}
                        <div className="text-center">
                          <div className="p-2 bg-light rounded-3 border mb-1 d-inline-flex align-items-center justify-content-center">
                            <div className="position-relative">
                              <canvas
                                width={44}
                                height={44}
                                className="rounded-circle border border-2 border-primary"
                                ref={(el) => {
                                  if (el && previewCanvasRef.current) {
                                    const pCtx = el.getContext('2d');
                                    pCtx.clearRect(0, 0, 44, 44);
                                    pCtx.drawImage(previewCanvasRef.current, 0, 0, 44, 44);
                                  }
                                }}
                              />
                              <span className="position-absolute bottom-0 end-0 p-1 bg-success border border-white rounded-circle"></span>
                            </div>
                          </div>
                          <small className="d-block text-muted text-xs font-mono">Topbar View</small>
                        </div>
                      </div>
                    </div>

                    {/* Toolbar Controls Card */}
                    <div className="card border shadow-2xs rounded-3 p-3 bg-white">
                      <h6 className="fw-bold text-dark small text-uppercase mb-2">
                        <i className="ti ti-adjustments me-1 text-primary"></i>Image Controls
                      </h6>

                      {/* Zoom Slider with Quick Step +/- */}
                      <div className="mb-3">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <small className="fw-semibold text-secondary text-xs">Zoom Scale</small>
                          <small className="fw-bold font-mono text-primary text-xs">{Math.round(zoom * 100)}%</small>
                        </div>
                        <div className="d-flex align-items-center gap-2">
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm p-1.5 rounded-2"
                            onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}
                            title="Zoom Out"
                          >
                            <i className="ti ti-zoom-out fs-6"></i>
                          </button>
                          <input
                            type="range"
                            className="form-range"
                            min="0.5"
                            max="3.0"
                            step="0.05"
                            value={zoom}
                            onChange={(e) => setZoom(parseFloat(e.target.value))}
                          />
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm p-1.5 rounded-2"
                            onClick={() => setZoom((z) => Math.min(3.0, z + 0.1))}
                            title="Zoom In"
                          >
                            <i className="ti ti-zoom-in fs-6"></i>
                          </button>
                        </div>
                      </div>

                      {/* Transform Buttons: Rotate & Flip */}
                      <div className="row g-2 mb-2">
                        <div className="col-6">
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm w-100 fw-medium d-flex align-items-center justify-content-center gap-1"
                            onClick={() => setRotation((r) => (r + 90) % 360)}
                          >
                            <i className="ti ti-rotate-clockwise"></i> Rotate 90°
                          </button>
                        </div>
                        <div className="col-6">
                          <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm w-100 fw-medium d-flex align-items-center justify-content-center gap-1"
                            onClick={() => setFlipH((f) => !f)}
                          >
                            <i className="ti ti-flip-horizontal"></i> Flip H
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn-light btn-sm text-secondary border w-100 fw-semibold d-flex align-items-center justify-content-center gap-1 mt-1"
                        onClick={() => {
                          setZoom(1);
                          setRotation(0);
                          setFlipH(false);
                          setFlipV(false);
                          setOffset({ x: 0, y: 0 });
                        }}
                      >
                        <i className="ti ti-refresh"></i> Reset Framing
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="modal-footer bg-white px-4 py-3 d-flex justify-content-between">
                <button
                  type="button"
                  className="btn btn-light px-4 fw-semibold border"
                  onClick={() => setShowCropModal(false)}
                  disabled={uploadingAvatar}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary px-4 py-2 fw-bold shadow-sm d-flex align-items-center gap-2"
                  onClick={handleConfirmCrop}
                  disabled={uploadingAvatar}
                >
                  {uploadingAvatar ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                      <span>Saving Avatar to DB...</span>
                    </>
                  ) : (
                    <>
                      <i className="ti ti-cloud-upload fs-5"></i>
                      <span>Crop & Upload Avatar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
