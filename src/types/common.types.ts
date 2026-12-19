export interface ResponseResult<T = any> {
  IsSuccess: boolean;
  Message?: string | null;
  ErrorCode?: string | null;
  Data?: T;
}

export interface PaginationModel<T> {
  TotalRecords: number;
  Records: T[];
}

export interface BaseFilterParams {
  PageNumber?: number;
  PageSize?: number;
  SearchString?: string;
  IsActive?: boolean;
}
