import nodemailer from 'nodemailer';

export const sendMail = async (to: string, subject: string, text: string) => {
  const user = process.env.MAIL_USER;
  const pass = process.env.MAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error('Missing mail configuration');
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  await transporter.sendMail({
    from: `"FieldPulse Admin" <${user}>`,
    to,
    subject,
    text,
  });
};
