import bcrypt from 'bcryptjs';
import { UserModel } from '../src/models/user.model';
import { startTestDB, stopTestDB, clearTestDB } from './setup';

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

describe('UserModel', () => {
  it('зберігає хеш bcrypt замість пароля', async () => {
    const user = await UserModel.create({ email: 'a@example.com', password: 'plain-password' });

    const stored = await UserModel.findById(user._id).select('+password');

    expect(stored?.password).not.toBe('plain-password');
    expect(stored?.password).toMatch(/^\$2[aby]\$10\$/);
    await expect(bcrypt.compare('plain-password', stored!.password)).resolves.toBe(true);
  });

  it('генерує різну сіль для однакових паролів', async () => {
    await UserModel.create({ email: 'a@example.com', password: 'same-password' });
    await UserModel.create({ email: 'b@example.com', password: 'same-password' });

    const users = await UserModel.find().select('+password');

    expect(users[0]!.password).not.toBe(users[1]!.password);
  });

  it('pre-save hook не хешує пароль повторно, якщо він не змінювався', async () => {
    const user = await UserModel.create({ email: 'a@example.com', password: 'plain-password' });
    const doc = await UserModel.findById(user._id).select('+password');
    const hashBefore = doc!.password;

    doc!.email = 'renamed@example.com';
    await doc!.save();

    const after = await UserModel.findById(user._id).select('+password');
    expect(after!.password).toBe(hashBefore);
    await expect(after!.comparePassword('plain-password')).resolves.toBe(true);
  });

  it('pre-save hook хешує новий пароль при його зміні', async () => {
    const user = await UserModel.create({ email: 'a@example.com', password: 'old-password' });
    const doc = await UserModel.findById(user._id).select('+password');

    doc!.password = 'new-password';
    await doc!.save();

    await expect(doc!.comparePassword('new-password')).resolves.toBe(true);
    await expect(doc!.comparePassword('old-password')).resolves.toBe(false);
  });

  it('не повертає хеш пароля у вибірках за замовчуванням', async () => {
    await UserModel.create({ email: 'a@example.com', password: 'plain-password' });

    const user = await UserModel.findOne({ email: 'a@example.com' });

    expect(user?.password).toBeUndefined();
  });

  it('toJSON не містить password та _id', async () => {
    const user = await UserModel.create({ email: 'a@example.com', password: 'plain-password' });

    const json = user.toJSON() as unknown as Record<string, unknown>;

    expect(json).toEqual({ id: user.id, email: 'a@example.com', createdAt: user.createdAt });
  });

  it('нормалізує email до нижнього регістру', async () => {
    const user = await UserModel.create({ email: '  John@Example.COM ', password: 'plain-password' });

    expect(user.email).toBe('john@example.com');
  });

  it('унікальний індекс не дозволяє дублікати email', async () => {
    await UserModel.create({ email: 'a@example.com', password: 'plain-password' });

    await expect(
      UserModel.create({ email: 'A@example.com', password: 'another-password' }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('має лише createdAt, без updatedAt', async () => {
    const user = await UserModel.create({ email: 'a@example.com', password: 'plain-password' });

    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.toObject()).not.toHaveProperty('updatedAt');
  });
});
