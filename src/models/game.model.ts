import { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export type Difficulty = 'easy' | 'medium' | 'hard';

/** Поля документа гри (без _id — його додає MongoDB). */
export interface IGame {
  title: string;
  description?: string;
  minPlayers: number;
  maxPlayers: number;
  playTimeMinutes: number;
  difficulty: Difficulty;
  /** Користувач, який створив запис; лише він може змінювати й видаляти гру. */
  ownerId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

/** Обчислювані поля, яких немає в базі. */
export interface IGameVirtuals {
  /** Діапазон гравців у вигляді рядка, наприклад «3–4» або «2». */
  playersRange: string;
}

export type GameDocument = HydratedDocument<IGame, IGameVirtuals>;
type GameModelType = Model<IGame, object, object, IGameVirtuals>;

const gameSchema = new Schema<IGame, GameModelType, object, object, IGameVirtuals>(
  {
    title: {
      type: String,
      required: [true, 'Назва гри обов\'язкова'],
      trim: true,
      minlength: [1, 'Назва не може бути порожньою'],
      maxlength: [100, 'Назва не може бути довшою за 100 символів'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Опис не може бути довшим за 500 символів'],
    },
    minPlayers: { type: Number, required: true, min: 1, max: 20 },
    maxPlayers: { type: Number, required: true, min: 1, max: 20 },
    playTimeMinutes: { type: Number, required: true, min: 5, max: 600 },
    difficulty: {
      type: String,
      required: true,
      enum: { values: ['easy', 'medium', 'hard'], message: 'Невідома складність: {VALUE}' },
      default: 'medium',
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Власник запису обов\'язковий'],
      index: true,
    },
  },
  {
    // Mongoose сам веде createdAt та updatedAt
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      // Зберігаємо контракт API з лаб. 3: назовні віддаємо `id`, а не `_id`
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret._id;
        return ret;
      },
    },
  }
);

// Кастомний валідатор: діапазон гравців має бути несуперечливим
gameSchema.path('maxPlayers').validate(function (this: IGame, value: number) {
  return value >= this.minPlayers;
}, 'maxPlayers не може бути меншим за minPlayers');

gameSchema.virtual('playersRange').get(function (this: IGame) {
  return this.minPlayers === this.maxPlayers
    ? String(this.minPlayers)
    : `${this.minPlayers}–${this.maxPlayers}`;
});

// Унікальність назви: одна й та сама гра не додається двічі
gameSchema.index({ title: 1 }, { unique: true });
// Індекси під фільтри з завдання 6
gameSchema.index({ difficulty: 1 });
gameSchema.index({ playTimeMinutes: 1 });

export const GameModel = model<IGame, GameModelType>('Game', gameSchema);
