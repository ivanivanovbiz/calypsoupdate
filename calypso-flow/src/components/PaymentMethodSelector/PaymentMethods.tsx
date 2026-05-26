import * as React from "react";
import { PaymentMethod } from "./PaymentMethod";

type Method = {
  id: string;
  title: string;
  description: string;
  icon?: string;
};

interface PaymentMethodsProps {
  methods: Method[];
  onSelectMethod: (method: string) => void;
}

export function PaymentMethods({ methods, onSelectMethod }: PaymentMethodsProps) {
  return (
    <section className="flex relative flex-col gap-8 justify-center items-center self-stretch px-4 pt-0 pb-8">
        <h2 className="relative self-stretch text-lg font-bold tracking-tight dark:text-gray2-dark text-gray2-light">
        Выберите способ оплаты
      </h2>

      <div className="flex relative flex-col gap-3 justify-center items-center self-stretch">
        {methods.map((method, index) => (
          <React.Fragment key={method.id}>
            <PaymentMethod
              title={method.title}
              description={method.description}
              iconType={method.icon}
              onClick={ () => onSelectMethod(method.id)}
            />
            {index < methods.length - 1 && (
              <div className="flex ml-20 relative flex-col justify-center items-center self-stretch">
                <div className="relative h-px bg-whiteDefault dark:bg-darkBorder w-full" />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    </section>
  );
}
