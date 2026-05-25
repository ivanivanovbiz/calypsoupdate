import React from 'react';
import BankCard from '../BankCard/BankCard';
import classes from './bankdetailspage.module.scss';

const BankDetailsPage = ({ currentCards, highlightedIds }) => {
  return (
    <div className={classes.cardsContainer}>
      {currentCards.length ? currentCards.map((card) => {
        return (
          <BankCard 
            key={card.id} 
            {...card} 
            isHighlighted={highlightedIds?.has(card.id)} 
          />
        );
      }) : (
        ""
      )}
    </div>
  );
};

export default BankDetailsPage;
