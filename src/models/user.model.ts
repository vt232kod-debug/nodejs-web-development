import bcrypt from 'bcryptjs';
import { Schema, model, type Model } from 'mongoose';

/** Кількість раундів bcrypt (2^10 ітерацій); сіль генерується автоматично. */
export const BCRYPT_ROUNDS = 10;

export interface IUser {
  email: string;
  /** Зберігається лише хеш bcrypt, ніколи не сирий пароль. */
  password: string;
  createdAt: Date;
}

interface IUserMethods {
  comparePassword(candidate: string): Promise<boolean>;
}

type UserModelType = Model<IUser, object, IUserMethods>;

const userSchema = new Schema<IUser, UserModelType, IUserMethods>(
  {
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    // select: false — хеш не потрапляє у вибірки, якщо його не запитати явно
    password: { type: String, required: true, select: false },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret._id;
        delete ret.password;
        return ret;
      },
    },
  },
);

userSchema.index({ email: 1 }, { unique: true });

// Хешуємо лише якщо пароль новий або змінений — інакше при кожному save()
// хеш хешувався б повторно і користувач не зміг би увійти
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, BCRYPT_ROUNDS);
});

userSchema.method('comparePassword', function (this: IUser, candidate: string) {
  return bcrypt.compare(candidate, this.password);
});

export const UserModel = model<IUser, UserModelType>('User', userSchema);
