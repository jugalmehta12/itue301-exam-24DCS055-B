import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5050/api/v1';

const TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];

const getTodayDateString = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export default function BookAppointmentPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);

  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(getTodayDateString);
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [visitType, setVisitType] = useState('in-person');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bookedNo, setBookedNo] = useState('');

  useEffect(() => {
    let active = true;

    const fetchDoctors = async () => {
      setLoadingDoctors(true);
      try {
        const res = await fetch(`${API_URL}/doctors`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || 'Failed to load doctors.');
        }
        if (active) {
          const list = data.doctors || [];
          setDoctors(list);
          const firstAvailable = list.find((d) => d.isAvailable) || list[0];
          if (firstAvailable) {
            setDoctorId(firstAvailable._id);
          }
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to load doctors list.');
        }
      } finally {
        if (active) {
          setLoadingDoctors(false);
        }
      }
    };

    fetchDoctors();
    return () => {
      active = false;
    };
  }, []);

  // Derive payable fee during render from selected doctor and visitType (no separate state)
  const selectedDoctor = doctors.find((d) => d._id === doctorId);
  const payableFee = selectedDoctor
    ? visitType === 'video'
      ? Math.round(selectedDoctor.consultationFee * 0.8)
      : selectedDoctor.consultationFee
    : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBookedNo('');
    setSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          doctorId,
          date,
          timeSlot,
          visitType,
        }),
      });

      if (res.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Could not book appointment.');
      }

      setBookedNo(data.appointment?.appointmentNo || 'Confirmed');
    } catch (err) {
      setError(err.message || 'Failed to book appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="page-container">
      <div className="page-header">
        <h1>Book an Appointment</h1>
        <p className="muted">
          Select a doctor, preferred date, time slot, and visit mode. Video visits receive a 20% fee discount.
        </p>
      </div>

      <div className="card form-card">
        {loadingDoctors ? (
          <div className="loading-state">Loading available doctors...</div>
        ) : (
          <form onSubmit={handleSubmit} className="form-stack">
            {error && <div className="alert alert-error">{error}</div>}
            {bookedNo && (
              <div className="alert alert-success">
                Appointment booked successfully! Reference No: <strong>{bookedNo}</strong>{' '}
                — <Link to="/my-appointments">View My Appointments</Link>
              </div>
            )}

            <label className="field">
              <span>Select Doctor</span>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                required
              >
                <option value="" disabled>
                  -- Choose a Doctor --
                </option>
                {doctors.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.name} ({doc.specialization}) — ₹{doc.consultationFee}
                    {!doc.isAvailable ? ' [Unavailable]' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="form-row">
              <label className="field">
                <span>Appointment Date</span>
                <input
                  type="date"
                  value={date}
                  min={getTodayDateString()}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </label>

              <label className="field">
                <span>Time Slot</span>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  required
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="field">
              <span>Visit Type</span>
              <div className="radio-group">
                <label className="radio-option">
                  <input
                    type="radio"
                    name="visitType"
                    value="in-person"
                    checked={visitType === 'in-person'}
                    onChange={(e) => setVisitType(e.target.value)}
                  />
                  <span>In-Person Consultation (100% fee)</span>
                </label>

                <label className="radio-option">
                  <input
                    type="radio"
                    name="visitType"
                    value="video"
                    checked={visitType === 'video'}
                    onChange={(e) => setVisitType(e.target.value)}
                  />
                  <span>Video Consultation (20% off)</span>
                </label>
              </div>
            </div>

            <div className="fee-banner">
              <span>Payable fee: </span>
              <strong>₹{payableFee !== null ? payableFee : '—'}</strong>
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={submitting || !doctorId}
            >
              {submitting ? 'Booking Appointment...' : 'Confirm Appointment'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
