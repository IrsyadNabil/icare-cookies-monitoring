'use client';

import * as React from 'react';
import {
  Controller,
  FormProvider,
  useFormContext,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const Form = FormProvider;

interface FieldContextValue {
  name: string;
}

const FieldContext = React.createContext<FieldContextValue | null>(null);

interface ItemContextValue {
  id: string;
}

const ItemContext = React.createContext<ItemContextValue | null>(null);

function FormField<
  TValues extends FieldValues = FieldValues,
  TName extends FieldPath<TValues> = FieldPath<TValues>,
>(props: ControllerProps<TValues, TName>) {
  return (
    <FieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FieldContext.Provider>
  );
}

function useFieldMeta() {
  const fieldCtx = React.useContext(FieldContext);
  const itemCtx = React.useContext(ItemContext);
  const { getFieldState, formState } = useFormContext();

  if (!fieldCtx || !itemCtx) {
    throw new Error('Komponen field harus digunakan di dalam FormField dan FormItem.');
  }

  const state = getFieldState(fieldCtx.name, formState);

  return {
    name: fieldCtx.name,
    inputId: `${itemCtx.id}-input`,
    errorId: `${itemCtx.id}-error`,
    descriptionId: `${itemCtx.id}-desc`,
    error: state.error,
  };
}

function FormItem({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const id = React.useId();
  return (
    <ItemContext.Provider value={{ id }}>
      <div className={cn('space-y-2', className)} {...props} />
    </ItemContext.Provider>
  );
}

function FormLabel({
  className,
  ...props
}: React.ComponentProps<typeof Label>) {
  const { inputId, error } = useFieldMeta();
  return (
    <Label
      htmlFor={inputId}
      className={cn(error && 'text-[#991B1B]', className)}
      {...props}
    />
  );
}

function FormControl({
  children,
}: {
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}) {
  const { inputId, errorId, descriptionId, error } = useFieldMeta();
  return React.cloneElement(children, {
    id: inputId,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? `${descriptionId} ${errorId}` : descriptionId,
  });
}

function FormDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  const { descriptionId } = useFieldMeta();
  return (
    <p
      id={descriptionId}
      className={cn('text-[15px] text-[#6E6E73]', className)}
      {...props}
    />
  );
}

function FormMessage({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  const { errorId, error } = useFieldMeta();
  const text = error?.message ? String(error.message) : children;
  if (!text) return null;

  return (
    <p
      id={errorId}
      role="alert"
      className={cn('text-[15px] font-medium text-[#991B1B]', className)}
      {...props}
    >
      {text}
    </p>
  );
}

export {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
};
