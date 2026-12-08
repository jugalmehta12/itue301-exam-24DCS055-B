const express = require('express');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const validateAppointment = require('../middleware/validateAppointment');
const appointmentEvents = require('../events/appointmentEvents');

const router = express.Router();

const STATUS_PROGRESSION = [
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
];

const generateAppointmentNo = () => {
  const randomDigits = Math.floor(100 + Math.random() * 900);
  return `MS${Date.now()}${randomDigits}`;
};

// POST /api/v1/appointments (Patient)
router.post(
  '/',
  authGuard,
  authorize('patient'),
  validateAppointment,
  async (req, res, next) => {
    try {
      const { doctorId, date, timeSlot, visitType } = req.normalizedAppointment;

      const doctor = await Doctor.findById(doctorId);
      if (!doctor) {
        return res.status(400).json({
          success: false,
          message: 'Selected doctor does not exist.',
        });
      }

      if (!doctor.isAvailable) {
        return res.status(400).json({
          success: false,
          message: `${doctor.name} is currently unavailable for appointments.`,
        });
      }

      // Check for double-booking (non-cancelled appointment on same doctor, date, timeSlot)
      const clash = await Appointment.findOne({
        doctorId,
        date,
        timeSlot,
        status: { $ne: 'cancelled' },
      });

      if (clash) {
        return res.status(409).json({
          success: false,
          message: `Time slot ${timeSlot} is already booked for ${doctor.name} on this date.`,
        });
      }

      // Server-side fee calculation (ignoring any fee sent by client)
      const computedFee =
        visitType === 'video'
          ? Math.round(doctor.consultationFee * 0.8)
          : doctor.consultationFee;

      const appointment = await Appointment.create({
        appointmentNo: generateAppointmentNo(),
        patientId: req.user.id,
        doctorId,
        date,
        timeSlot,
        visitType,
        fee: computedFee,
        status: 'booked',
      });

      // Emit event asynchronously without blocking the 201 response
      appointmentEvents.emit('appointment-booked', {
        appointmentNo: appointment.appointmentNo,
        doctorName: doctor.name,
        date: appointment.date,
        timeSlot: appointment.timeSlot,
      });

      const populated = await Appointment.findById(appointment._id).populate(
        'doctorId',
        'name specialization'
      );

      return res.status(201).json({
        success: true,
        appointment: populated,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/v1/appointments/my (Patient)
router.get('/my', authGuard, authorize('patient'), async (req, res, next) => {
  try {
    const appointments = await Appointment.find({ patientId: req.user.id })
      .sort({ date: -1, createdAt: -1 })
      .populate('doctorId', 'name specialization');

    return res.status(200).json({
      success: true,
      appointments,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/appointments (Doctor - view clinic queue)
router.get('/', authGuard, authorize('doctor'), async (_req, res, next) => {
  try {
    const appointments = await Appointment.find()
      .sort({ date: -1, timeSlot: 1 })
      .populate('doctorId', 'name specialization')
      .populate('patientId', 'name phone');

    return res.status(200).json({
      success: true,
      appointments,
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/appointments/:id/cancel (Owner only)
router.patch('/:id/cancel', authGuard, async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only cancel your own appointments.',
      });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel appointment with status '${appointment.status}'. Only 'booked' appointments can be cancelled.`,
      });
    }

    appointment.status = 'cancelled';
    await appointment.save();

    const populated = await Appointment.findById(appointment._id).populate(
      'doctorId',
      'name specialization'
    );

    return res.status(200).json({
      success: true,
      appointment: populated,
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/appointments/:id/status (Doctor - forward-only status transition)
router.patch(
  '/:id/status',
  authGuard,
  authorize('doctor'),
  async (req, res, next) => {
    try {
      const appointment = await Appointment.findById(req.params.id);

      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: 'Appointment not found.',
        });
      }

      const currentIdx = STATUS_PROGRESSION.indexOf(appointment.status);
      if (currentIdx === -1 || currentIdx === STATUS_PROGRESSION.length - 1) {
        return res.status(400).json({
          success: false,
          message: `Cannot transition appointment from '${appointment.status}'.`,
        });
      }

      const nextStatus = STATUS_PROGRESSION[currentIdx + 1];
      const requestedStatus = req.body?.status;

      if (requestedStatus && requestedStatus !== nextStatus) {
        return res.status(400).json({
          success: false,
          message: `Invalid status transition from '${appointment.status}' to '${requestedStatus}'. Next allowed status is '${nextStatus}'.`,
        });
      }

      appointment.status = nextStatus;
      await appointment.save();

      const populated = await Appointment.findById(appointment._id)
        .populate('doctorId', 'name specialization')
        .populate('patientId', 'name phone');

      return res.status(200).json({
        success: true,
        appointment: populated,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
