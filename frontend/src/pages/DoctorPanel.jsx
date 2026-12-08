import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const NEXT_STATUS_LABEL = {
  booked: 'Check In Patient',
  'checked-in': 'Start Consultation',
  'in-consultation': 'Mark Completed',
};

export default function DoctorPanel() {
  const { token, user, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    let active = true;

    const loadDoctorData = async () => {
      setLoading(true);
      try {
        const [apptRes, docRes] = await Promise.all([
          fetch(`${API_URL}/appointments`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/doctors`),
        ]);

        if (apptRes.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }

        const apptData = await apptRes.json();
        const docData = await docRes.json();

        if (active) {
          setAppointments(apptData.appointments || []);
          setDoctors(docData.doctors || []);
        }
      } catch {
        if (active) {
          setStatusMessage('Unable to load clinic queue at the moment.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadDoctorData();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  const handleAdvanceStatus = async (id) => {
    setStatusMessage('');
    try {
      const res = await fetch(`${API_URL}/appointments/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to update status.');
      }
      setAppointments((prev) =>
        prev.map((a) => (a._id === data.appointment._id ? data.appointment : a))
      );
      setStatusMessage(
        `Updated ${data.appointment.appointmentNo} to "${data.appointment.status}".`
      );
    } catch (err) {
      setStatusMessage(err.message);
    }
  };

  const handleToggleAvailability = async (doctorId) => {
    setStatusMessage('');
    try {
      const res = await fetch(`${API_URL}/doctors/${doctorId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to update availability.');
      }
      setDoctors((prev) =>
        prev.map((d) => (d._id === data.doctor._id ? data.doctor : d))
      );
      setStatusMessage(
        `${data.doctor.name} availability set to ${data.doctor.isAvailable ? 'Available' : 'Unavailable'} (cache invalidated).`
      );
    } catch (err) {
      setStatusMessage(err.message);
    }
  };

  return (
    <section className="page-container">
      <div className="page-header">
        <h1>Doctor Panel — Consultation & Status Updates</h1>
        <p className="muted">
          Signed in as {user?.name || 'Doctor'}. Move patients through visit stages:
          booked → checked-in → in-consultation → completed.
        </p>
      </div>

      {statusMessage && <div className="alert alert-info">{statusMessage}</div>}

      <div className="card doctor-section">
        <h2>Patient Status Updates</h2>
        {loading ? (
          <div className="loading-state">Loading clinic appointments...</div>
        ) : appointments.length === 0 ? (
          <div className="empty-state">
            Status updates workspace ready. Booked patient visits will appear here for
            check-in, consultation, and completion.
          </div>
        ) : (
          <div className="queue-list">
            {appointments.map((appt) => (
              <div key={appt._id} className="queue-item">
                <div>
                  <strong>{appt.appointmentNo}</strong> —{' '}
                  {appt.patientId?.name || 'Patient'} with{' '}
                  {appt.doctorId?.name || 'Doctor'} ({appt.timeSlot}, {appt.visitType})
                  <span className="queue-status"> [{appt.status}]</span>
                </div>
                {NEXT_STATUS_LABEL[appt.status] && (
                  <button
                    type="button"
                    className="btn-primary btn-inline"
                    onClick={() => handleAdvanceStatus(appt._id)}
                  >
                    {NEXT_STATUS_LABEL[appt.status]}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card doctor-section">
        <h2>Doctor Availability Controls</h2>
        <div className="queue-list">
          {doctors.map((doc) => (
            <div key={doc._id} className="queue-item">
              <div>
                <strong>{doc.name}</strong> ({doc.specialization}) —{' '}
                <span>{doc.isAvailable ? 'Available' : 'Unavailable'}</span>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => handleToggleAvailability(doc._id)}
              >
                Toggle Availability
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
