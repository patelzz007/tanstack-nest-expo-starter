/** What a parameter decorator of our own may hand to a handler, beside the endpoint's input. */
type ContextValue = object | string | number | boolean | null | undefined;

/**
 * Binds a controller method to an endpoint, and refuses to compile when the method takes or returns something else
 * than the contract says.
 */
export interface HandlerDecorator<TInput, TOutput> {
  /** For a method that takes only the endpoint's input, or nothing. */
  <TMethod extends (input: TInput) => TOutput>(target: object, name: string, descriptor: TypedPropertyDescriptor<TMethod>): void;
  /** For a method with more parameters after the input. Each of them needs a parameter decorator that fills it. */
  <TContext extends ContextValue[], TResult extends TOutput>(
    target: object,
    name: string,
    descriptor: TypedPropertyDescriptor<(input: TInput, ...context: TContext) => TResult>,
  ): void;
}
