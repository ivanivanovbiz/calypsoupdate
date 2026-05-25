import React from "react";
import { PrimaryTitle } from "../../../components/ui/typography";
import { PrimaryButton } from "../../../components/ui/";
import classes from "./employees.module.scss";
import UserTable from "./UserTable/UserTable";
import AddEmployees from "./AddEmployees/AddEmployees";
import { useGetMeQuery } from "../../../api/auth";

const Employees = () => {
  const [isModal, setIsModal] = React.useState(false);
  const {data} = useGetMeQuery()
  console.log(data);
  
  const isAdmin = data.email === 'admin@gmail.com'
  return (
    <div>
      <div className={classes.header}>
        <PrimaryTitle>Сотрудники</PrimaryTitle>
        <PrimaryButton style={{ width: 300 }} onClick={() => setIsModal(true)}>
          Добавить сотрудника 
        </PrimaryButton>
      </div>
      <UserTable />
      {
        isModal && <AddEmployees setIsModal={setIsModal} />
      }
    </div>
  );
};

export default Employees;
