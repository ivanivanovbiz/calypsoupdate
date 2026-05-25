import classes from './primaryButtton.module.scss';

/**
 * @param {'default' | 'yellow'} [props.type='default'] - Тип кнопки
 */

const PrimaryButton = ({ type = 'default', children, ...props }) => {
  return (
    <button className={classes.primaryButton + ' ' + (type==='yellow' ? classes.yellow : '')} {...props}>
      {children}
    </button>
  );
};

export default PrimaryButton;

