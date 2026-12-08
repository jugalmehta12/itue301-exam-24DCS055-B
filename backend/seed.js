require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Doctor = require('./models/Doctor');
const User = require('./models/User');
const Appointment = require('./models/Appointment');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medislot';

const doctorsSeed = [
  {
    name: 'Dr. Ananya Mehta',
    specialization: 'Cardiology',
    consultationFee: 800,
    isAvailable: true,
  },
  {
    name: 'Dr. Rohan Patel',
    specialization: 'Dermatology',
    consultationFee: 500,
    isAvailable: true,
  },
  {
    name: 'Dr. Kavita Shah',
    specialization: 'Pediatrics',
    consultationFee: 600,
    isAvailable: true,
  },
  {
    name: 'Dr. Vikram Desai',
    specialization: 'Orthopedics',
    consultationFee: 900,
    isAvailable: false,
  },
];

const seed = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB for seeding...');

    const seededDoctors = [];
    for (const doc of doctorsSeed) {
      const savedDoc = await Doctor.findOneAndUpdate(
        { name: doc.name },
        { $set: doc },
        { upsert: true, returnDocument: 'after', runValidators: true }
      );
      seededDoctors.push(savedDoc);
    }
    console.log(`Seeded ${seededDoctors.length} doctors (including 1 unavailable).`);

    // Seed a doctor user account directly in MongoDB (since /register enforces patient role)
    const doctorPassword = await bcrypt.hash('Doctor@123', 10);
    await User.findOneAndUpdate(
      { email: 'doctor@medislot.com' },
      {
        $set: {
          name: 'Dr. Ananya Mehta',
          email: 'doctor@medislot.com',
          password: doctorPassword,
          phone: '9876543210',
          role: 'doctor',
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
    console.log('Seeded doctor login: doctor@medislot.com / Doctor@123 (role: doctor)');

    // Seed a sample patient account for convenience
    const patientPassword = await bcrypt.hash('Patient@123', 10);
    const patientUser = await User.findOneAndUpdate(
      { email: 'patient@medislot.com' },
      {
        $set: {
          name: 'Aarav Sharma',
          email: 'patient@medislot.com',
          password: patientPassword,
          phone: '9123456780',
          role: 'patient',
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
    console.log('Seeded patient login: patient@medislot.com / Patient@123 (role: patient)');

    // Seed sample appointments showing different statuses and visit types
    const sampleAppointments = [
      {
        appointmentNo: 'MS100001',
        patientId: patientUser._id,
        doctorId: seededDoctors[1]._id, // Dr. Rohan Patel (₹500)
        date: new Date('2026-12-21T00:00:00.000Z'),
        timeSlot: '09:00',
        visitType: 'video',
        fee: Math.round(seededDoctors[1].consultationFee * 0.8), // ₹400
        status: 'booked',
      },
      {
        appointmentNo: 'MS100002',
        patientId: patientUser._id,
        doctorId: seededDoctors[0]._id, // Dr. Ananya Mehta (₹800)
        date: new Date('2026-12-22T00:00:00.000Z'),
        timeSlot: '09:30',
        visitType: 'in-person',
        fee: seededDoctors[0].consultationFee, // ₹800
        status: 'checked-in',
      },
      {
        appointmentNo: 'MS100003',
        patientId: patientUser._id,
        doctorId: seededDoctors[2]._id, // Dr. Kavita Shah (₹600)
        date: new Date('2026-12-18T00:00:00.000Z'),
        timeSlot: '11:00',
        visitType: 'in-person',
        fee: seededDoctors[2].consultationFee, // ₹600
        status: 'completed',
      },
    ];

    for (const appt of sampleAppointments) {
      await Appointment.findOneAndUpdate(
        { appointmentNo: appt.appointmentNo },
        { $set: appt },
        { upsert: true, returnDocument: 'after', runValidators: true }
      );
    }
    console.log(`Seeded ${sampleAppointments.length} sample appointments.`);

    await mongoose.disconnect();
    console.log('Seeding complete.');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
};

seed();
