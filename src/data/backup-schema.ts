import { z } from 'zod';
import { portionRangeSchema, servingSizeSchema } from '../server/schemas';

const id = z.string().min(1);
const date = z.iso.date();
const time = z.iso.datetime({offset:true});
const optionalText = z.string().optional();
const positive = z.number().positive();
const nutrient = z.number().nonnegative();
const macrosSchema = z.object({ calories: nutrient, protein: nutrient, carbs: nutrient, fat: nutrient });
const source = z.enum(['usda','openfoodfacts','custom','recipe','ai_estimate']);
const status = z.enum(['estimated','measured']);
const photoUri = z.string().regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/).optional();
const ingredient = z.object({id,name:id,foodId:id.optional(),grams:positive,per100g:macrosSchema,source,estimateStatus:status});
const item = z.object({id,mealId:id,name:id,grams:positive.optional(),quantity:z.number().optional(),unitLabel:optionalText,
  ref:z.union([z.object({kind:z.literal('none')}),z.object({kind:z.enum(['recipe','batch','food']),id})]),
  source,estimateStatus:status,per100g:macrosSchema,totals:macrosSchema,confidence:z.number().optional(),
  gramsRange:portionRangeSchema.optional(),portionBasis:optionalText});
const schemas = {
  // Older Settings versions could round a positive height, weight or calorie target to zero.
  profile:z.object({id:z.literal('me'),heightCm:z.number().nonnegative(),weightKg:z.number().nonnegative(),age:positive.int().optional(),activityLevel:optionalText,
    goal:z.enum(['maintenance','fat_loss','muscle_gain','recomposition']),units:z.enum(['metric','imperial']),
    calorieTarget:z.number().nonnegative(),proteinTarget:positive,carbTarget:positive.optional(),fatTarget:positive.optional(),
    activityCreditEnabled:z.boolean(),activityCreditPercent:z.number().min(0).max(100),updatedAt:time}),
  foods:z.object({id,name:id,brand:optionalText,per100g:macrosSchema,source,sourceRef:optionalText,servings:z.array(servingSizeSchema),saved:z.boolean(),createdAt:time}),
  recipes:z.object({id,name:id,notes:optionalText,photoUri,ingredients:z.array(ingredient),cookedWeightG:positive.optional(),servings:positive.optional(),createdAt:time,updatedAt:time}),
  recipe_batches:z.object({id,recipeId:id,note:optionalText,ingredients:z.array(ingredient),cookedWeightG:positive,totals:macrosSchema,per100g:macrosSchema,createdAt:time}),
  meals:z.object({id,date,timestamp:time,mealType:z.enum(['breakfast','lunch','dinner','snack']),name:optionalText,photoUri,inputText:optionalText,items:z.array(item),createdAt:time,updatedAt:time})
    .refine(meal=>meal.items.every(entry=>entry.mealId===meal.id)),
  calibrations:z.object({id,name:id,grams:positive,foodId:id.optional(),foodName:optionalText,history:z.array(z.object({grams:positive,at:time})),createdAt:time,updatedAt:time}),
  weight_records:z.object({id,date,weightKg:positive,note:optionalText}),
  activity_records:z.object({id,date,source:z.enum(['manual','healthkit']),activityType:id,caloriesBurned:z.number().nonnegative(),durationMin:positive.optional(),timestamp:time,externalId:optionalText}),
  water:z.object({id:date,ml:z.number().nonnegative()})
};
export const storeNames = Object.keys(schemas) as (keyof typeof schemas)[];
export class BackupValidationError extends Error {}

export function validateBackup(input: unknown) {
  const envelope = z.object({format:z.literal('fuel-diary'),version:z.literal(1),tables:z.record(z.string(),z.unknown())}).safeParse(input);
  if (!envelope.success) throw new BackupValidationError('Choose a version 1 Fuel diary JSON backup.');
  const {tables} = envelope.data;
  if (Object.keys(tables).length !== storeNames.length) throw new BackupValidationError('Choose a complete Fuel backup with all diary tables.');
  return storeNames.map(name => {
    const result = z.array(schemas[name]).safeParse(tables[name]);
    if (!result.success) {
      const location = result.error.issues[0].path.join('.');
      throw new BackupValidationError(`Check the backup field ${name}${location ? '.' + location : ''} and try again.`);
    }
    const rows = result.data;
    if (new Set(rows.map(row => row.id)).size !== rows.length) {
      throw new BackupValidationError('Remove duplicate record IDs in ' + name + ' before restoring.');
    }
    if (name === 'weight_records') {
      const dates = rows.map(row => 'date' in row ? row.date : undefined);
      if (new Set(dates).size !== dates.length) throw new BackupValidationError('Keep one weight record per date before restoring.');
    }
    return {name,rows};
  });
}
